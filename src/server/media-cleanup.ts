/**
 * Finds and deletes uploaded files that nothing on the site uses any more:
 * images in Cloudinary under `esho/` and résumé PDFs in Supabase Storage.
 * Server-only (uses the secret key and the Cloudinary API secret).
 *
 * A file counts as used if any row in any content table references it, either
 * as an ImageAsset/FileAsset `publicId` or as a Cloudinary URL inside text
 * (images inserted into markdown bodies). Files younger than the grace period
 * are always kept, so an upload that has not been saved yet is never removed.
 */
import { v2 as cloudinary } from 'cloudinary'

import { CLOUDINARY_ROOT, collectPublicIds, destroyImages } from '@/server/cloudinary'
import { requireServerEnv } from '@/server/env'
import { FILES_BUCKET, removeFiles } from '@/server/storage'
import { getServiceClient } from '@/server/supabase'
import type { Db } from '@/server/supabase'
import type { FileAsset } from '@/types'

const GRACE_MS = 24 * 60 * 60 * 1000

/** Tables (all columns) whose rows can reference uploads. `fronts.settings` holds per-front portraits, share images and résumés. */
export const CONTENT_TABLES = ['site_settings', 'page_content', 'projects', 'posts', 'testimonials', 'fronts'] as const

/** Matches the public id in a Cloudinary delivery URL, with or without transforms and version. */
const CLOUDINARY_URL = new RegExp(
  String.raw`res\.cloudinary\.com/[^/\s]+/image/upload/(?:[^\s"')]*?/)?(?:v\d+/)?(${CLOUDINARY_ROOT}/[^\s"')?#]+?)\.[a-z0-9]{2,5}`,
  'gi',
)

/** Matches the path of a résumé in a Supabase Storage URL (a file saved without its `publicId`). */
const STORAGE_URL = new RegExp(String.raw`/storage/v1/object/(?:public/)?${FILES_BUCKET}/(resume/[^\s"')?#/]+)`, 'gi')

const decoded = (path: string) => {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/** Walks any JSON value collecting referenced Cloudinary public ids and storage paths. */
export function collectReferences(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    for (const match of value.matchAll(CLOUDINARY_URL)) out.add(match[1])
    for (const match of value.matchAll(STORAGE_URL)) out.add(decoded(match[1]))
  } else if (Array.isArray(value)) {
    for (const v of value) collectReferences(v, out)
  } else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (key === 'publicId' && typeof v === 'string') out.add(v)
      else collectReferences(v, out)
    }
  }
  return out
}

interface StoredFile {
  id: string
  createdAt: number
}

async function listCloudinaryImages(): Promise<Array<StoredFile>> {
  cloudinary.config({
    cloud_name: requireServerEnv('VITE_CLOUDINARY_CLOUD_NAME'),
    api_key: requireServerEnv('CLOUDINARY_API_KEY'),
    api_secret: requireServerEnv('CLOUDINARY_API_SECRET'),
    secure: true,
  })
  const files: Array<StoredFile> = []
  let cursor: string | undefined
  do {
    const page = (await cloudinary.api.resources({
      type: 'upload',
      resource_type: 'image',
      prefix: `${CLOUDINARY_ROOT}/`,
      max_results: 500,
      next_cursor: cursor,
    })) as { resources: Array<{ public_id: string; created_at: string }>; next_cursor?: string }
    for (const r of page.resources) files.push({ id: r.public_id, createdAt: Date.parse(r.created_at) })
    cursor = page.next_cursor
  } while (cursor)
  return files
}

async function listStoredResumes(): Promise<Array<StoredFile>> {
  const { data, error } = await getServiceClient().storage.from(FILES_BUCKET).list('resume', { limit: 1000 })
  if (error) throw new Error(error.message)
  return data
    .filter((f) => f.id) // folders have no id
    // A missing date parses to NaN, which never passes the age check: the file is kept.
    .map((f) => ({ id: `resume/${f.name}`, createdAt: Date.parse(f.created_at ?? '') }))
}

/** A stable order for each table, so reading it in pages never skips a row. */
const TABLE_ORDER: Record<(typeof CONTENT_TABLES)[number], ReadonlyArray<string>> = {
  site_settings: ['id'],
  page_content: ['front', 'page', 'section'],
  projects: ['id'],
  posts: ['id'],
  testimonials: ['id'],
  fronts: ['slug'],
}

const PAGE_ROWS = 500

/** One page of a table, in `TABLE_ORDER`. The shape `findReferences` needs from the database client. */
type ReadPage = (
  table: (typeof CONTENT_TABLES)[number],
  from: number,
  to: number,
) => PromiseLike<{ data: Array<unknown> | null; error: { message: string } | null; count: number | null }>

const readPage =
  (db: Db): ReadPage =>
  (table, from, to) => {
    let query = db.from(table).select('*', { count: 'exact' })
    for (const column of TABLE_ORDER[table]) query = query.order(column as never)
    return query.range(from, to)
  }

/**
 * Every row of a table. The API returns a limited number of rows per request,
 * so this reads page by page until it has as many as the table says it holds.
 * A reference on a row that was never read would look unused, and its file
 * would be deleted.
 *
 * Pages are separate requests, so a row added or deleted in between could
 * shift the rest and hide one. If the table's row count moves between pages,
 * or the rows read do not add up to it, this throws and nothing is deleted.
 */
async function readAll(read: ReadPage, table: (typeof CONTENT_TABLES)[number]): Promise<Array<unknown>> {
  const rows: Array<unknown> = []
  let total: number | null = null
  for (;;) {
    const { data, error, count } = await read(table, rows.length, rows.length + PAGE_ROWS - 1)
    if (error) throw new Error(`[cleanup:${table}] ${error.message}`)
    if (count === null) throw new Error(`[cleanup:${table}] the table did not say how many rows it holds`)
    total ??= count
    if (count !== total) throw new Error(`[cleanup:${table}] the table changed while it was being read`)
    rows.push(...(data ?? []))
    if (rows.length === total) return rows
    if (rows.length > total || !data?.length) throw new Error(`[cleanup:${table}] read ${rows.length} of ${total} rows`)
  }
}

/** Everything any content row references. Pass `read` only in tests. */
export async function findReferences(db: Db = getServiceClient(), read: ReadPage = readPage(db)): Promise<Set<string>> {
  const refs = new Set<string>()
  const tables = await Promise.all(CONTENT_TABLES.map((table) => readAll(read, table)))
  for (const rows of tables) collectReferences(rows, refs)
  return refs
}

/**
 * The ids in `ids` that no content row references any more: not Main, not any
 * front's settings or sections, not a project, article or testimonial, and not
 * a markdown body. Call it after the write, so it sees what was just saved.
 * If that cannot be checked it returns nothing (so nothing is deleted now);
 * the scheduled sweep tidies up later. Never throws.
 */
export async function findUnused(
  db: Db,
  ids: ReadonlyArray<string | null | undefined>,
  read?: Parameters<typeof findReferences>[1],
): Promise<Array<string>> {
  const candidates = [...new Set(ids.filter((id): id is string => !!id))]
  if (candidates.length === 0) return []
  try {
    const used = await findReferences(db, read)
    return candidates.filter((id) => !used.has(id))
  } catch (err) {
    console.error('[cleanup] could not check what is still used; nothing deleted now', err)
    return []
  }
}

/**
 * Deletes the images `before` used and `after` does not (pass null for a
 * deleted row), but only those nothing else on the site still uses: a front
 * and Main can share an image, and so can two fronts. Call it after the
 * write. Never throws: a leftover file is better than a failed save.
 */
export async function destroyReplacedImages(db: Db, before: unknown, after: unknown) {
  const kept = collectPublicIds(after)
  const unused = await findUnused(db, [...collectPublicIds(before)].filter((id) => !kept.has(id)))
  if (unused.length === 0) return
  try {
    await destroyImages(unused)
  } catch (err) {
    console.error('[cloudinary] cleanup failed', unused, err)
  }
}

/** Same as `destroyReplacedImages`, for a stored file (the résumé PDF). Never throws. */
export async function removeReplacedFile(db: Db, before: FileAsset | null | undefined, after: FileAsset | null | undefined) {
  const oldId = before?.publicId
  if (!oldId || oldId === after?.publicId) return
  const unused = await findUnused(db, [oldId])
  await removeFiles(unused)
}

export interface MediaSweep {
  images: Array<string>
  files: Array<string>
  /** Unused but newer than the grace period, so kept for now. */
  recent: number
  checked: number
  deleted: boolean
}

/**
 * Lists unused uploads and, unless `dryRun`, deletes them. References are read
 * after listing, so a file saved while the sweep runs is still seen as used.
 */
export async function sweepMedia({ dryRun, graceMs = GRACE_MS }: { dryRun: boolean; graceMs?: number }): Promise<MediaSweep> {
  const [images, resumes] = await Promise.all([listCloudinaryImages(), listStoredResumes()])
  const refs = await findReferences()
  const cutoff = Date.now() - graceMs

  const unused = (files: Array<StoredFile>) => files.filter((f) => !refs.has(f.id))
  const old = (files: Array<StoredFile>) => files.filter((f) => f.createdAt < cutoff).map((f) => f.id)

  const unusedImages = unused(images)
  const unusedFiles = unused(resumes)
  const result: MediaSweep = {
    images: old(unusedImages),
    files: old(unusedFiles),
    recent: unusedImages.length + unusedFiles.length - old(unusedImages).length - old(unusedFiles).length,
    checked: images.length + resumes.length,
    deleted: false,
  }

  if (!dryRun && (result.images.length || result.files.length)) {
    // Cloudinary deletes at most 100 ids per call.
    for (let i = 0; i < result.images.length; i += 100) await destroyImages(result.images.slice(i, i + 100))
    await removeFiles(result.files)
    result.deleted = true
  }
  return result
}

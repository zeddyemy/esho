/**
 * Supabase Storage for documents (résumé PDFs). Server-only.
 * Cloudinary's free plan blocks PDF delivery, so files live here instead.
 */
import { getPublicClient, getServiceClient } from '@/server/supabase'
import type { FileAsset } from '@/types'

export const FILES_BUCKET = 'files'

/** Unique storage path for a new résumé upload. */
function resumePath(filename: string) {
  const safe = filename
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return `resume/${Date.now()}-${safe || 'resume'}.pdf`
}

/** Signed URL the admin's browser PUTs the file to. Valid for 2 hours. */
export async function signFileUpload(filename: string) {
  const path = resumePath(filename)
  const storage = getServiceClient().storage.from(FILES_BUCKET)
  const { data, error } = await storage.createSignedUploadUrl(path)
  if (error) throw new Error(error.message)
  return { uploadUrl: data.signedUrl, path, publicUrl: storage.getPublicUrl(path).data.publicUrl }
}

/**
 * Stores a PDF the server already received (same-origin admin upload), so the
 * admin's browser never has to reach *.supabase.co.
 */
export async function storeFile(filename: string, bytes: Uint8Array) {
  const path = resumePath(filename)
  const storage = getServiceClient().storage.from(FILES_BUCKET)
  const { error } = await storage.upload(path, bytes, { contentType: 'application/pdf', upsert: false })
  if (error) throw new Error(error.message)
  return { path, publicUrl: storage.getPublicUrl(path).data.publicUrl }
}

/**
 * Where the server fetches a stored résumé from. Only files in our own bucket
 * are trusted: the stored `publicId` is preferred, and a bare `url` is used only
 * when it points at this project's Supabase Storage. Anything else is null, so
 * /resume can never be turned into a proxy for arbitrary URLs.
 */
export function storedFileUrl(asset: FileAsset): string | null {
  const id = asset.publicId
  if (id && /^resume\/[^/]+\.pdf$/i.test(id) && !id.includes('..')) {
    return getPublicClient().storage.from(FILES_BUCKET).getPublicUrl(id).data.publicUrl
  }
  const base = getPublicClient().storage.from(FILES_BUCKET).getPublicUrl('').data.publicUrl
  try {
    const url = new URL(asset.url)
    const root = new URL(base)
    return url.origin === root.origin && url.pathname.startsWith(root.pathname) ? url.href : null
  } catch {
    return null
  }
}

/** Deletes stored files. Failures are logged, never thrown. */
export async function removeFiles(paths: Array<string | null | undefined>) {
  const valid = paths.filter((p): p is string => !!p && p.startsWith('resume/'))
  if (valid.length === 0) return
  const { error } = await getServiceClient().storage.from(FILES_BUCKET).remove(valid)
  if (error) console.error('[storage] cleanup failed', valid, error.message)
}

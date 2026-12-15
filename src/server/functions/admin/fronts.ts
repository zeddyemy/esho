import { createServerFn } from '@tanstack/react-start'
import { setCookie } from '@tanstack/react-start/server'
import { z } from 'zod'

import { MAIN_FRONT, normalizeFrontOverrides } from '@/lib/front-merge'
import { createFrontSchema, frontSlugSchema, updateFrontSchema } from '@/lib/schemas/fronts'
import { requireOtherFront } from '@/server/front-admin'
import { PREVIEW_COOKIE, PREVIEW_MAX_AGE_S } from '@/server/front-preview'
import { adminMiddleware } from '@/server/middleware'
import type { FrontOverrides } from '@/lib/front-merge'
import type { Json, Tables } from '@/types/database'

/** A front as the admin sees it. Main is always first. */
export interface AdminFront {
  slug: string
  name: string
  /** e.g. 'swe.esho.dev'; null until an address is connected. */
  host: string | null
  enabled: boolean
  indexable: boolean
  isMain: boolean
  /** What the front changes about Main (empty for Main). */
  overrides: FrontOverrides
}

function toAdminFront(r: Tables<'fronts'>): AdminFront {
  const isMain = r.slug === MAIN_FRONT
  return {
    slug: r.slug,
    name: r.name,
    host: r.host,
    enabled: r.enabled,
    indexable: r.indexable,
    isMain,
    overrides: isMain ? {} : normalizeFrontOverrides(r.settings),
  }
}

/** Postgres errors from `fronts` in words the owner can act on. */
function friendlyFrontError(error: { code?: string; message: string }): Error {
  if (error.code === '23505') {
    if (error.message.includes('host')) return new Error('Another front already uses that address. Choose a different one.')
    return new Error('Another front already uses that short name. Choose a different one.')
  }
  if (error.code === '23514') return new Error('That short name or address is not allowed. Check the format and try again.')
  return new Error(error.message)
}

export const listFronts = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async ({ context: { db } }): Promise<Array<AdminFront>> => {
    const { data, error } = await db.from('fronts').select('*').order('sort_order').order('created_at')
    if (error) throw new Error(error.message)
    const fronts = data.map(toAdminFront)
    return [...fronts.filter((f) => f.isMain), ...fronts.filter((f) => !f.isMain)]
  })

/** A new front starts switched off, hidden from search engines and identical to Main. */
export const createFront = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(createFrontSchema)
  .handler(async ({ data, context: { db } }) => {
    const { data: last } = await db.from('fronts').select('sort_order').order('sort_order', { ascending: false }).limit(1)
    const overrides: FrontOverrides = data.seoTitle ? { seo: { title: data.seoTitle } } : {}
    const { error } = await db.from('fronts').insert({
      slug: data.slug,
      name: data.name,
      enabled: false,
      indexable: false,
      settings: overrides as Json,
      sort_order: (last?.[0]?.sort_order ?? 0) + 1,
    })
    if (error) throw friendlyFrontError(error)
    return { slug: data.slug }
  })

/** Name, address and the two switches. Main has none of these to change. */
export const updateFront = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateFrontSchema)
  .handler(async ({ data, context: { db } }) => {
    requireOtherFront(data.slug)
    const { data: rows, error } = await db
      .from('fronts')
      .update({ name: data.name, host: data.host || null, enabled: data.enabled, indexable: data.indexable })
      .eq('slug', data.slug)
      .select('slug')
    if (error) throw friendlyFrontError(error)
    if (rows.length === 0) throw new Error('That front no longer exists.')
    return { ok: true as const }
  })

/**
 * Deletes a front and its own wording (its page sections go with it). Messages
 * sent from it are kept. Uploads are not deleted here: the scheduled clean-up
 * removes files once nothing uses them.
 */
export const deleteFront = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(z.object({ slug: frontSlugSchema }))
  .handler(async ({ data, context: { db } }) => {
    requireOtherFront(data.slug)
    const { error } = await db.from('fronts').delete().eq('slug', data.slug)
    if (error) throw friendlyFrontError(error)
    return { ok: true as const }
  })

/**
 * Starts the owner's preview of a front (switched on or not) on this address.
 * The cookie only names the front: the public pages show it only to a
 * signed-in admin (see server/front-preview.ts).
 */
export const startFrontPreview = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(z.object({ slug: frontSlugSchema }))
  .handler(async ({ data, context: { db } }) => {
    requireOtherFront(data.slug)
    const { data: row, error } = await db.from('fronts').select('slug').eq('slug', data.slug).maybeSingle()
    if (error) throw new Error(error.message)
    if (!row) throw new Error('That front no longer exists.')
    setCookie(PREVIEW_COOKIE, row.slug, {
      httpOnly: true,
      sameSite: 'lax',
      secure: !import.meta.env.DEV,
      path: '/',
      maxAge: PREVIEW_MAX_AGE_S,
    })
    return { ok: true as const }
  })

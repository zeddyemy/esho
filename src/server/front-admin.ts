/**
 * Admin-side helpers for fronts. Server-only: every caller runs behind
 * `adminMiddleware` and passes its `db` (the admin's session client).
 */
import { stableJson } from '@/lib/front-admin'
import { MAIN_FRONT, normalizeFrontOverrides } from '@/lib/front-merge'
import type { FrontOverrides } from '@/lib/front-merge'
import type { Db } from '@/server/supabase'
import type { Json } from '@/types/database'

/** Throws unless the front exists. Main always exists (the database refuses to delete it). */
export async function requireFront(db: Db, slug: string): Promise<void> {
  if (slug === MAIN_FRONT) return
  const { data, error } = await db.from('fronts').select('slug').eq('slug', slug).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('That front no longer exists. Pick another one in "Editing" at the top.')
}

/** Throws for Main: its settings live in their own table and are edited on the normal screens. */
export function requireOtherFront(slug: string) {
  if (slug === MAIN_FRONT) throw new Error('Main is edited on its own screens, not as a front.')
}

/**
 * Reads a front's stored overrides, applies `update` and writes the result.
 * Only valid override keys can be stored (identity keys never are): the result
 * is checked against `frontOverridesSchema`, and a value it would drop fails
 * the save instead of being lost quietly.
 */
export async function saveFrontOverrides(db: Db, slug: string, update: (current: FrontOverrides) => FrontOverrides) {
  requireOtherFront(slug)
  const { data, error } = await db.from('fronts').select('settings').eq('slug', slug).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('That front no longer exists. Pick another one in "Editing" at the top.')

  const next = update(normalizeFrontOverrides(data.settings))
  const clean = normalizeFrontOverrides(next)
  if (stableJson(clean) !== stableJson(next)) {
    throw new Error('Some of these values could not be saved. If you uploaded a file, upload it again and save.')
  }
  const { error: saveError } = await db.from('fronts').update({ settings: clean as Json }).eq('slug', slug)
  if (saveError) throw new Error(saveError.message)
}

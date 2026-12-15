import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { MAIN_FRONT, normalizeFrontOverrides } from '@/lib/front-merge'
import { frontInput, frontSlugSchema } from '@/lib/schemas/fronts'
import { sectionVisibilitySchema } from '@/lib/schemas/sections'
import { normalizeHiddenSections } from '@/lib/sections'
import { requireFront, requireOtherFront } from '@/server/front-admin'
import { adminMiddleware } from '@/server/middleware'
import type { SectionVisibilityInput } from '@/lib/schemas/sections'

export interface AdminSectionVisibility extends SectionVisibilityInput {
  /** True while a front has no switches of its own and shows Main's. Always false for Main. */
  followsMain: boolean
}

/**
 * The section switches of a front. On a front, `showTestimonials` is what the
 * front shows (Main's switch and the front's own "hide" in Settings); it is
 * changed in Settings there, not on this screen.
 */
export const getSectionVisibility = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .validator(frontInput)
  .handler(async ({ data: { front }, context: { db } }): Promise<AdminSectionVisibility> => {
    await requireFront(db, front)
    const fronts = front === MAIN_FRONT ? [MAIN_FRONT] : [front, MAIN_FRONT]
    const [rows, settings, frontRow] = await Promise.all([
      db.from('page_content').select('front, data').in('front', fronts).eq('page', 'site').eq('section', 'visibility'),
      db.from('site_settings').select('show_testimonials').eq('id', 1).single(),
      front === MAIN_FRONT ? null : db.from('fronts').select('settings').eq('slug', front).maybeSingle(),
    ])
    if (rows.error) throw new Error(rows.error.message)
    if (settings.error) throw new Error(settings.error.message)
    if (frontRow?.error) throw new Error(frontRow.error.message)

    const own = rows.data.find((r) => r.front === front)
    const main = rows.data.find((r) => r.front === MAIN_FRONT)
    const hidesTestimonials = normalizeFrontOverrides(frontRow?.data?.settings).showTestimonials === false
    return {
      hidden: normalizeHiddenSections((own ?? main)?.data),
      showTestimonials: settings.data.show_testimonials && !hidesTestimonials,
      followsMain: front !== MAIN_FRONT && !own,
    }
  })

/**
 * Writes only the hidden list (and, on Main, the testimonials switch); section
 * content rows are untouched. On a front this saves the front's own switches.
 */
export const updateSectionVisibility = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(sectionVisibilitySchema.and(frontInput))
  .handler(async ({ data, context: { db } }) => {
    await requireFront(db, data.front)
    const { error } = await db
      .from('page_content')
      .upsert(
        { front: data.front, page: 'site', section: 'visibility', data: { hidden: data.hidden } },
        { onConflict: 'front,page,section' },
      )
    if (error) throw new Error(error.message)

    // Testimonials are Main's setting; a front hides them in its own Settings.
    if (data.front !== MAIN_FRONT) return { ok: true as const }
    const { error: settingsError } = await db
      .from('site_settings')
      .update({ show_testimonials: data.showTestimonials })
      .eq('id', 1)
    if (settingsError) throw new Error(settingsError.message)
    return { ok: true as const }
  })

/** "Reset to Main": the front shows and hides the same sections as Main again. */
export const resetSectionVisibility = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(z.object({ front: frontSlugSchema }))
  .handler(async ({ data: { front }, context: { db } }) => {
    requireOtherFront(front)
    await requireFront(db, front)
    const { error } = await db
      .from('page_content')
      .delete()
      .eq('front', front)
      .eq('page', 'site')
      .eq('section', 'visibility')
    if (error) throw new Error(error.message)
    return { ok: true as const }
  })

import { createServerFn } from '@tanstack/react-start'

import { applySeo } from '@/lib/front-admin'
import { updateFrontSeoSchema } from '@/lib/schemas/fronts'
import { seoSettingsSchema } from '@/lib/schemas/seo'
import { saveFrontOverrides } from '@/server/front-admin'
import { normalizeSeo } from '@/lib/seo-pages'
import { destroyReplacedImages } from '@/server/media-cleanup'
import { adminMiddleware } from '@/server/middleware'
import type { SeoSettingsInput } from '@/lib/schemas/seo'

/** Raw stored values: a blank title or description means "automatic" on the public site. */
export const getAdminSeo = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async ({ context: { db } }): Promise<SeoSettingsInput> => {
    const { data, error } = await db.from('site_settings').select('seo').eq('id', 1).single()
    if (error) throw new Error(error.message)
    return normalizeSeo(data.seo)
  })

/** Writes only `site_settings.seo`; every other setting is untouched. */
export const updateSeo = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(seoSettingsSchema)
  .handler(async ({ data, context: { db } }) => {
    const { data: before } = await db.from('site_settings').select('seo').eq('id', 1).single()
    const { error } = await db.from('site_settings').update({ seo: data }).eq('id', 1)
    if (error) throw new Error(error.message)
    await destroyReplacedImages(db, before?.seo, data)
    return { ok: true as const }
  })

/**
 * A front's title, description and share image. Empty follows Main. Uploads
 * are never deleted here: the scheduled clean-up removes files once nothing uses them.
 */
export const updateFrontSeo = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateFrontSeoSchema)
  .handler(async ({ data: { front, values }, context: { db } }) => {
    await saveFrontOverrides(db, front, (current) => applySeo(current, values))
    return { ok: true as const }
  })

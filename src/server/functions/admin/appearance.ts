import { createServerFn } from '@tanstack/react-start'

import { normalizeAppearance } from '@/lib/appearance'
import { applyAppearance } from '@/lib/front-admin'
import { appearanceSchema } from '@/lib/schemas/appearance'
import { updateFrontAppearanceSchema } from '@/lib/schemas/fronts'
import { saveFrontOverrides } from '@/server/front-admin'
import { adminMiddleware } from '@/server/middleware'
import type { Appearance } from '@/lib/appearance'

export const getAppearance = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async ({ context: { db } }): Promise<Appearance> => {
    const { data, error } = await db.from('site_settings').select('appearance').eq('id', 1).single()
    if (error) throw new Error(error.message)
    return normalizeAppearance(data.appearance)
  })

export const updateAppearance = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(appearanceSchema)
  .handler(async ({ data, context: { db } }) => {
    const { error } = await db.from('site_settings').update({ appearance: data }).eq('id', 1)
    if (error) throw new Error(error.message)
    return { ok: true as const }
  })

/** Stores only the values that differ from Main's appearance, so the rest keeps following Main. */
export const updateFrontAppearance = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateFrontAppearanceSchema)
  .handler(async ({ data: { front, values }, context: { db } }) => {
    const { data, error } = await db.from('site_settings').select('appearance').eq('id', 1).single()
    if (error) throw new Error(error.message)
    const main = normalizeAppearance(data.appearance)
    await saveFrontOverrides(db, front, (current) => applyAppearance(current, main, values))
    return { ok: true as const }
  })

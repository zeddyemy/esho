import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { normalizeAppearance } from '@/lib/appearance'
import { applyAppearance } from '@/lib/front-admin'
import { appearanceSchema } from '@/lib/schemas/appearance'
import { frontSlugSchema, updateFrontAppearanceSchema } from '@/lib/schemas/fronts'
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

/**
 * "Reset to Main": deletes the front's own appearance, so it follows Main's
 * current look. Done here, not by saving Main's values from the browser,
 * which could be out of date and would be stored as the front's own choices.
 */
export const resetFrontAppearance = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(z.object({ front: frontSlugSchema }))
  .handler(async ({ data: { front }, context: { db } }) => {
    await saveFrontOverrides(db, front, ({ appearance: _appearance, ...rest }) => rest)
    return { ok: true as const }
  })

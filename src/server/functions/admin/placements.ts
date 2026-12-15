import { createServerFn } from '@tanstack/react-start'

import { isEmptyPlacement } from '@/lib/front-placement'
import { placementKindInput, savePlacementsSchema } from '@/lib/schemas/fronts'
import { requireFront, requireOtherFront } from '@/server/front-admin'
import { adminMiddleware } from '@/server/middleware'
import type { Placement, PlacementChoice, PlacementKind } from '@/lib/front-placement'
import type { Db } from '@/server/supabase'

/**
 * A front's choices for the shared library (see lib/front-placement.ts):
 * what it hides, its order and, for projects, what it features. Main has no
 * choices of its own; its items are edited on the normal screens.
 */

const TABLES = {
  project: 'projects',
  experience: 'experiences',
  stack_group: 'stack_groups',
  testimonial: 'testimonials',
} as const satisfies Record<PlacementKind, string>

async function requirePlacementFront(db: Db, front: string) {
  requireOtherFront(front)
  await requireFront(db, front)
}

export const getFrontPlacements = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .validator(placementKindInput)
  .handler(async ({ data: { front, kind }, context: { db } }): Promise<Array<Placement>> => {
    await requirePlacementFront(db, front)
    const { data, error } = await db
      .from('front_items')
      .select('kind, item_id, hidden, featured, sort_order')
      .eq('front', front)
      .eq('kind', kind)
    if (error) throw new Error(error.message)
    return data.map((r) => ({ kind: r.kind, itemId: r.item_id, hidden: r.hidden, featured: r.featured, sortOrder: r.sort_order }))
  })

/**
 * Saves the choices for some items of one kind on a front, in one call. Rows
 * that say something are written; rows that say nothing are deleted. Ids that
 * are not in that kind's table are ignored.
 */
export const saveFrontPlacements = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(savePlacementsSchema)
  .handler(async ({ data: { front, kind, choices }, context: { db } }) => {
    await requirePlacementFront(db, front)
    // The last choice for an id wins.
    const byId = new Map<string, PlacementChoice>(choices.map((c) => [c.itemId, c]))
    const { data: existing, error } = await db.from(TABLES[kind]).select('id').in('id', [...byId.keys()])
    if (error) throw new Error(error.message)
    const known = existing.map((r) => byId.get(r.id)).filter((c): c is PlacementChoice => c !== undefined)
    // Featured is a project choice only.
    const clean = known.map((c) => ({ ...c, featured: kind === 'project' ? c.featured : null }))

    const write = clean
      .filter((c) => !isEmptyPlacement(c))
      .map((c) => ({ front, kind, item_id: c.itemId, hidden: c.hidden, featured: c.featured, sort_order: c.sortOrder }))
    const remove = clean.filter((c) => isEmptyPlacement(c)).map((c) => c.itemId)

    const [written, removed] = await Promise.all([
      write.length ? db.from('front_items').upsert(write, { onConflict: 'front,kind,item_id' }) : null,
      remove.length ? db.from('front_items').delete().eq('front', front).eq('kind', kind).in('item_id', remove) : null,
    ])
    if (written?.error) throw new Error(written.error.message)
    if (removed?.error) throw new Error(removed.error.message)
    return { ok: true as const }
  })

/** Forgets every choice the front made for one kind, so that list follows Main again. */
export const resetFrontPlacements = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(placementKindInput)
  .handler(async ({ data: { front, kind }, context: { db } }) => {
    await requirePlacementFront(db, front)
    const { error } = await db.from('front_items').delete().eq('front', front).eq('kind', kind)
    if (error) throw new Error(error.message)
    return { ok: true as const }
  })

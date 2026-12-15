/**
 * How a front shows the shared library (projects, experience, tool groups,
 * testimonials): which items it hides, in what order, and (projects only)
 * which it features. Stored in `front_items`; no row means "same as Main".
 *
 * Pure and free of `@/lib/seo`, so plain-Node unit tests can import it.
 */

export const PLACEMENT_KINDS = ['project', 'experience', 'stack_group', 'testimonial'] as const
export type PlacementKind = (typeof PLACEMENT_KINDS)[number]

/** One `front_items` row, as read for a front. */
export interface Placement {
  kind: string
  itemId: string
  hidden: boolean
  /** Projects only. Null follows the project's own value. */
  featured: boolean | null
  /** Null follows Main's order. */
  sortOrder: number | null
}

/** A library item as Main has it: `sortOrder` is Main's order, `featured` exists on projects only. */
export interface PlaceableItem {
  id: string
  sortOrder: number
  featured?: boolean
  /** Set by `placeItems` when the front chose "Not featured here" (projects only). */
  notFeaturedHere?: boolean
}

/** True when a row changes nothing about the item, so it should not be stored. */
export function isEmptyPlacement(p: Pick<Placement, 'hidden' | 'featured' | 'sortOrder'>) {
  return !p.hidden && p.featured === null && p.sortOrder === null
}

/** This kind's rows keyed by item id. Rows of another kind are ignored. */
export function placementMap(placements: ReadonlyArray<Placement>, kind: PlacementKind): Map<string, Placement> {
  return new Map(placements.filter((p) => p.kind === kind).map((p) => [p.itemId, p]))
}

/**
 * Every item in the order the front shows them, hidden ones included (the
 * admin list needs those). Items the front has given an order come first, in
 * that order; the rest follow in Main's order. A row for an item that is not
 * in `items` is ignored.
 */
export function orderItems<T extends PlaceableItem>(items: ReadonlyArray<T>, placements: ReadonlyArray<Placement>, kind: PlacementKind): Array<T> {
  const rows = placementMap(placements, kind)
  const mainOrder = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.sortOrder - b.item.sortOrder || a.index - b.index)
    .map(({ item }) => item)
  const ordered = mainOrder
    .map((item, index) => ({ item, index, order: rows.get(item.id)?.sortOrder ?? null }))
    .filter((e): e is { item: T; index: number; order: number } => e.order !== null)
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ item }) => item)
  const rest = mainOrder.filter((item) => (rows.get(item.id)?.sortOrder ?? null) === null)
  return [...ordered, ...rest]
}

/**
 * The homepage's "Selected work": the featured projects, or, when none are
 * featured, the first `fallback` ones. A project the front marked "Not
 * featured here" is never in it, so a front can empty the section.
 */
export function selectedWork<T extends PlaceableItem>(projects: ReadonlyArray<T>, fallback: number): Array<T> {
  const featured = projects.filter((p) => p.featured)
  return featured.length ? featured : projects.filter((p) => !p.notFeaturedHere).slice(0, fallback)
}

/** The project's featured flag on this front: the front's choice, else the project's own. */
export function effectiveFeatured(item: PlaceableItem, row: Placement | undefined): boolean {
  return row?.featured ?? item.featured ?? false
}

/**
 * The list as the front shows it: hidden items removed, the front's order,
 * and (for projects) the front's featured choice. With no rows for this kind
 * the items come back exactly as given, so Main is never changed.
 */
export function placeItems<T extends PlaceableItem>(items: ReadonlyArray<T>, placements: ReadonlyArray<Placement>, kind: PlacementKind): Array<T> {
  const rows = placementMap(placements, kind)
  if (rows.size === 0) return [...items]
  return orderItems(items, placements, kind)
    .filter((item) => !rows.get(item.id)?.hidden)
    .map((item) => {
      const row = rows.get(item.id)
      if (kind !== 'project' || row?.featured == null || !('featured' in item)) return item
      // An explicit "no" is marked, so a fallback list (the homepage's "first four") can leave it out too.
      return row.featured ? { ...item, featured: true } : { ...item, featured: false, notFeaturedHere: true }
    })
}

/** One item's choices on a front, as the admin saves them. */
export type PlacementChoice = Pick<Placement, 'itemId' | 'hidden' | 'featured' | 'sortOrder'>

/**
 * A kind's rows after saving `choices`: each choice replaces that item's row,
 * and a choice that says nothing removes it (it is deleted on save too).
 */
export function applyPlacementChoices(
  placements: ReadonlyArray<Placement>,
  kind: PlacementKind,
  choices: ReadonlyArray<PlacementChoice>,
): Array<Placement> {
  const rows = placementMap(placements, kind)
  for (const choice of choices) {
    if (isEmptyPlacement(choice)) rows.delete(choice.itemId)
    else rows.set(choice.itemId, { kind, ...choice })
  }
  return [...rows.values()]
}

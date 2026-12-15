import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { applyPlacementChoices, effectiveFeatured, isEmptyPlacement, orderItems, placeItems, selectedWork } from '@/lib/front-placement'
import type { Placement } from '@/lib/front-placement'

const projects = [
  { id: 'a', sortOrder: 1, featured: true },
  { id: 'b', sortOrder: 2, featured: false },
  { id: 'c', sortOrder: 3, featured: true },
  { id: 'd', sortOrder: 4, featured: false },
]

const row = (itemId: string, change: Partial<Placement> = {}, kind = 'project'): Placement => ({
  kind,
  itemId,
  hidden: false,
  featured: null,
  sortOrder: null,
  ...change,
})

const ids = (items: Array<{ id: string }>) => items.map((i) => i.id)

describe('placeItems', () => {
  it('returns the items exactly as Main has them when the front has no rows', () => {
    const placed = placeItems(projects, [], 'project')
    assert.deepEqual(placed, projects)
    assert.notEqual(placed, projects)
  })

  it('removes items hidden on the front', () => {
    assert.deepEqual(ids(placeItems(projects, [row('b', { hidden: true }), row('d', { hidden: true })], 'project')), ['a', 'c'])
  })

  it('lets the front feature a project Main does not', () => {
    const placed = placeItems(projects, [row('b', { featured: true })], 'project')
    assert.equal(placed.find((p) => p.id === 'b')?.featured, true)
  })

  it('lets the front stop featuring a project Main features', () => {
    const placed = placeItems(projects, [row('a', { featured: false })], 'project')
    assert.equal(placed.find((p) => p.id === 'a')?.featured, false)
  })

  it('follows the project when featured is null', () => {
    const placed = placeItems(projects, [row('a', { hidden: false, sortOrder: 9 }), row('b', { sortOrder: 8 })], 'project')
    assert.equal(placed.find((p) => p.id === 'a')?.featured, true)
    assert.equal(placed.find((p) => p.id === 'b')?.featured, false)
  })

  it('puts items the front ordered first, then the rest in Main order', () => {
    const placed = placeItems(projects, [row('d', { sortOrder: 1 }), row('b', { sortOrder: 2 })], 'project')
    assert.deepEqual(ids(placed), ['d', 'b', 'a', 'c'])
  })

  it('keeps gaps and ties in the front order stable', () => {
    const placed = placeItems(projects, [row('c', { sortOrder: 10 }), row('d', { sortOrder: 10 }), row('a', { sortOrder: 50 })], 'project')
    assert.deepEqual(ids(placed), ['c', 'd', 'a', 'b'])
  })

  it('ignores a row for an item that no longer exists', () => {
    const placed = placeItems(projects, [row('gone', { sortOrder: 1, featured: true }), row('zz', { hidden: true })], 'project')
    assert.deepEqual(ids(placed), ['a', 'b', 'c', 'd'])
  })

  it('ignores rows of another kind', () => {
    const placed = placeItems(projects, [row('a', { hidden: true }, 'experience'), row('d', { sortOrder: 1 }, 'testimonial')], 'project')
    assert.deepEqual(placed, projects)
  })

  it('never sets featured on items that do not have it', () => {
    const jobs = [
      { id: 'x', sortOrder: 1 },
      { id: 'y', sortOrder: 2 },
    ]
    const placed = placeItems(jobs, [row('y', { featured: true, sortOrder: 1 }, 'experience')], 'experience')
    assert.deepEqual(placed, [{ id: 'y', sortOrder: 2 }, { id: 'x', sortOrder: 1 }])
  })

  it('sorts by Main order when given out of order', () => {
    const shuffled = [projects[2], projects[0], projects[3], projects[1]]
    assert.deepEqual(ids(placeItems(shuffled, [row('d', { hidden: true })], 'project')), ['a', 'b', 'c'])
  })
})

describe('orderItems', () => {
  it('keeps hidden items, in the front order', () => {
    assert.deepEqual(ids(orderItems(projects, [row('c', { hidden: true, sortOrder: 1 })], 'project')), ['c', 'a', 'b', 'd'])
  })
})

describe('effectiveFeatured', () => {
  it('uses the front choice, else the project', () => {
    assert.equal(effectiveFeatured(projects[0], undefined), true)
    assert.equal(effectiveFeatured(projects[0], row('a', { featured: false })), false)
    assert.equal(effectiveFeatured(projects[1], row('b')), false)
  })
})

describe('isEmptyPlacement', () => {
  it('is true only for a row that changes nothing', () => {
    assert.equal(isEmptyPlacement({ hidden: false, featured: null, sortOrder: null }), true)
    assert.equal(isEmptyPlacement({ hidden: true, featured: null, sortOrder: null }), false)
    assert.equal(isEmptyPlacement({ hidden: false, featured: false, sortOrder: null }), false)
    assert.equal(isEmptyPlacement({ hidden: false, featured: null, sortOrder: 0 }), false)
  })
})

describe('applyPlacementChoices', () => {
  it('replaces rows, drops rows that say nothing and ignores other kinds', () => {
    const before = [row('a', { hidden: true }), row('b', { sortOrder: 2 }), row('a', { hidden: true }, 'experience')]
    const after = applyPlacementChoices(before, 'project', [
      { itemId: 'a', hidden: false, featured: null, sortOrder: null },
      { itemId: 'c', hidden: false, featured: true, sortOrder: null },
    ])
    assert.deepEqual(after, [row('b', { sortOrder: 2 }), row('c', { featured: true })])
  })
})

describe('selectedWork (the homepage list)', () => {
  it('is the featured projects, exactly as before, when the front has no choices', () => {
    assert.deepEqual(ids(selectedWork(placeItems(projects, [], 'project'), 4)), ['a', 'c'])
  })

  it('falls back to the first few when nothing is featured', () => {
    const none = projects.map((p) => ({ ...p, featured: false }))
    assert.deepEqual(ids(selectedWork(none, 3)), ['a', 'b', 'c'])
  })

  it('never falls back to a project the front marked "Not featured here"', () => {
    // The front un-features both of Main's featured projects: the fallback shows the others only.
    const placed = placeItems(projects, [row('a', { featured: false }), row('c', { featured: false })], 'project')
    assert.deepEqual(ids(selectedWork(placed, 4)), ['b', 'd'])
    // Un-featuring every project empties the list, so the section is hidden.
    const all = placeItems(projects, projects.map((p) => row(p.id, { featured: false })), 'project')
    assert.deepEqual(selectedWork(all, 4), [])
  })

  it('marks only an explicit "no"; Main and "As Main" items carry no mark', () => {
    const placed = placeItems(projects, [row('a', { featured: false }), row('b', { featured: true }), row('c', { hidden: true })], 'project')
    assert.deepEqual(placed.map((p) => [p.id, p.featured, 'notFeaturedHere' in p]), [
      ['a', false, true],
      ['b', true, false],
      ['d', false, false],
    ])
  })
})

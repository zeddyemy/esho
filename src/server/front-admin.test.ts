import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { saveFrontOverrides } from '@/server/front-admin'
import type { Db } from '@/server/supabase'

interface Row {
  slug: string
  settings: unknown
  updated_at: string
}

/**
 * In-memory stand-in for the two calls `saveFrontOverrides` makes on `fronts`.
 * `beforeWrite` runs between the read and the write, to play another tab.
 */
function fakeDb(row: Row | null, beforeWrite?: (row: Row) => void) {
  const db = {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: row ? { settings: row.settings, updated_at: row.updated_at } : null, error: null }) }),
      }),
      update: (values: { settings: unknown }) => {
        const filters: Record<string, unknown> = {}
        const query = {
          eq: (column: string, value: unknown) => {
            filters[column] = value
            return query
          },
          select: async () => {
            if (row) beforeWrite?.(row)
            if (!row || filters.slug !== row.slug || filters.updated_at !== row.updated_at) return { data: [], error: null }
            row.settings = values.settings
            row.updated_at = 'later'
            return { data: [{ slug: row.slug }], error: null }
          },
        }
        return query
      },
    }),
  }
  return db as unknown as Db
}

describe('saveFrontOverrides', () => {
  it('saves the changed overrides and keeps the rest', async () => {
    const row: Row = { slug: 'swe', settings: { roleTitle: 'Engineer', seo: { title: 'SWE' } }, updated_at: 't1' }
    await saveFrontOverrides(fakeDb(row), 'swe', (current) => ({ ...current, tagline: 'Builds things' }))
    assert.deepEqual(row.settings, { roleTitle: 'Engineer', tagline: 'Builds things', seo: { title: 'SWE' } })
  })

  it('refuses to save over a change made since it read the front', async () => {
    const row: Row = { slug: 'swe', settings: { roleTitle: 'Engineer' }, updated_at: 't1' }
    // Another tab saves the SEO title between this save's read and its write.
    const db = fakeDb(row, (r) => {
      if (r.updated_at !== 't1') return
      r.settings = { roleTitle: 'Engineer', seo: { title: 'From the other tab' } }
      r.updated_at = 't2'
    })
    await assert.rejects(
      saveFrontOverrides(db, 'swe', (current) => ({ ...current, tagline: 'Builds things' })),
      /changed somewhere else/,
    )
    assert.deepEqual(row.settings, { roleTitle: 'Engineer', seo: { title: 'From the other tab' } })
  })

  it('refuses Main, a missing front and values that cannot be stored', async () => {
    await assert.rejects(saveFrontOverrides(fakeDb(null), 'main', (c) => c), /Main is edited/)
    await assert.rejects(saveFrontOverrides(fakeDb(null), 'swe', (c) => c), /no longer exists/)
    const row: Row = { slug: 'swe', settings: {}, updated_at: 't1' }
    await assert.rejects(
      saveFrontOverrides(fakeDb(row), 'swe', (c) => ({ ...c, ownerName: 'Someone else' }) as typeof c),
      /could not be saved/,
    )
    assert.deepEqual(row.settings, {})
  })
})

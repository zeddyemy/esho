import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONTENT_TABLES, findReferences } from '@/server/media-cleanup'
import type { Db } from '@/server/supabase'

/** In-memory stand-in for `db.from(table).select('*')`. */
function fakeDb(tables: Record<string, Array<unknown>>) {
  const read: Array<string> = []
  const db = {
    from: (table: string) => ({
      select: async () => {
        read.push(table)
        return { data: tables[table] ?? [], error: null }
      },
    }),
  }
  return { db: db as unknown as Db, read }
}

describe('media cleanup references', () => {
  it('scans the fronts table', () => {
    assert.ok((CONTENT_TABLES as ReadonlyArray<string>).includes('fronts'))
  })

  it('keeps a portrait, share image or résumé referenced only from fronts.settings', async () => {
    const { db, read } = fakeDb({
      site_settings: [{ id: 1, portrait: { src: 'https://x', publicId: 'esho/main-portrait' } }],
      fronts: [
        {
          slug: 'swe',
          settings: {
            portrait: { src: 'https://x', width: 1, height: 1, alt: '', publicId: 'esho/swe-portrait' },
            seo: { image: { src: 'https://x', width: 1, height: 1, alt: '', publicId: 'esho/swe-share' } },
            resume: { url: 'https://x/r.pdf', filename: 'r.pdf', bytes: 1, publicId: 'resume/swe.pdf', uploadedAt: '' },
          },
        },
      ],
    })
    const refs = await findReferences(db)
    assert.ok(read.includes('fronts'))
    for (const id of ['esho/main-portrait', 'esho/swe-portrait', 'esho/swe-share', 'resume/swe.pdf']) {
      assert.ok(refs.has(id), `${id} should count as used`)
    }
  })

  it('fails instead of deleting when a table cannot be read', async () => {
    const db = {
      from: (table: string) => ({
        select: async () =>
          table === 'fronts' ? { data: null, error: { message: 'relation "fronts" does not exist' } } : { data: [], error: null },
      }),
    } as unknown as Db
    await assert.rejects(findReferences(db), /cleanup:fronts/)
  })
})

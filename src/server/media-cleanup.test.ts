import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONTENT_TABLES, collectReferences, findReferences, findUnused } from '@/server/media-cleanup'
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

  it('counts a résumé saved by address only (no publicId) as used', () => {
    const refs = collectReferences({
      resume: { url: 'https://abc.supabase.co/storage/v1/object/public/files/resume/My%20CV-123.pdf', publicId: null },
    })
    assert.deepEqual([...refs], ['resume/My CV-123.pdf'])
  })

  it('only calls a replaced file unused when nothing else on the site points at it', async () => {
    const { db } = fakeDb({
      site_settings: [{ portrait: { publicId: 'esho/main-portrait' } }],
      // A front's copy of a section that still shows an image Main just replaced.
      page_content: [{ front: 'swe', page: 'home', section: 'hero', data: { image: { publicId: 'esho/shared-hero' } } }],
      // An image pasted into an article body.
      posts: [{ body: '![x](https://res.cloudinary.com/demo/image/upload/v1/esho/posts/inline.jpg)' }],
      fronts: [{ settings: { portrait: { publicId: 'esho/shared-portrait' }, resume: { publicId: 'resume/shared.pdf' } } }],
    })
    const unused = await findUnused(db, [
      'esho/shared-hero',
      'esho/shared-portrait',
      'esho/posts/inline',
      'resume/shared.pdf',
      'esho/old-hero',
      'esho/old-hero',
      null,
      'resume/old.pdf',
    ])
    assert.deepEqual(unused, ['esho/old-hero', 'resume/old.pdf'])
  })

  it('calls nothing unused when the site cannot be read, and does not read at all with nothing to check', async () => {
    const broken = { from: () => ({ select: async () => ({ data: null, error: { message: 'down' } }) }) } as unknown as Db
    const quiet = console.error
    console.error = () => undefined
    try {
      assert.deepEqual(await findUnused(broken, ['esho/old-hero']), [])
    } finally {
      console.error = quiet
    }

    const { db, read } = fakeDb({})
    assert.deepEqual(await findUnused(db, [null, undefined]), [])
    assert.deepEqual(read, [])
  })
})

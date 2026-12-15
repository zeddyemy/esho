import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONTENT_TABLES, collectReferences, findReferences, findUnused } from '@/server/media-cleanup'
import type { Db } from '@/server/supabase'

type Read = NonNullable<Parameters<typeof findReferences>[1]>

/** In-memory stand-in for reading a table page by page. `perRequest` plays the API's row limit. */
function fakeRead(tables: Record<string, Array<unknown>>, perRequest = 1000) {
  const read: Array<string> = []
  const page: Read = async (table, from, to) => {
    read.push(table)
    const rows = tables[table] ?? []
    return { data: rows.slice(from, Math.min(to + 1, from + perRequest)), error: null, count: rows.length }
  }
  return { page, read }
}

const noDb = {} as Db

describe('media cleanup references', () => {
  it('scans the fronts table', () => {
    assert.ok((CONTENT_TABLES as ReadonlyArray<string>).includes('fronts'))
  })

  it('keeps a portrait, share image or résumé referenced only from fronts.settings', async () => {
    const { page, read } = fakeRead({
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
    const refs = await findReferences(noDb, page)
    assert.ok(read.includes('fronts'))
    for (const id of ['esho/main-portrait', 'esho/swe-portrait', 'esho/swe-share', 'resume/swe.pdf']) {
      assert.ok(refs.has(id), `${id} should count as used`)
    }
  })

  it('fails instead of deleting when a table cannot be read', async () => {
    const broken: Read = async (table) =>
      table === 'fronts'
        ? { data: null, error: { message: 'relation "fronts" does not exist' }, count: null }
        : { data: [], error: null, count: 0 }
    await assert.rejects(findReferences(noDb, broken), /cleanup:fronts/)
  })

  it('reads every row of a table, however few the API returns per request', async () => {
    // 1,203 projects, the API giving 200 at a time: the last one still counts as used.
    const projects = Array.from({ length: 1203 }, (_, i) => ({ id: i, cover: { publicId: `esho/projects/cover-${i}` } }))
    const { page, read } = fakeRead({ projects }, 200)
    const refs = await findReferences(noDb, page)
    assert.equal(refs.size, 1203)
    assert.ok(refs.has('esho/projects/cover-1202'))
    assert.equal(read.filter((t) => t === 'projects').length, 7)
  })

  it('fails when a row is deleted between two pages, rather than miss the row that moved up', async () => {
    // 502 projects read 500 at a time. After the first page one early project is deleted,
    // so the old row 500 slides into the first page's range and would never be read.
    let projects = Array.from({ length: 502 }, (_, i) => ({ id: i, cover: { publicId: `esho/projects/cover-${i}` } }))
    let requests = 0
    const racing: Read = async (table, from, to) => {
      if (table !== 'projects') return { data: [], error: null, count: 0 }
      if (requests++ === 1) projects = projects.filter((p) => p.id !== 3)
      return { data: projects.slice(from, to + 1), error: null, count: projects.length }
    }
    await assert.rejects(findReferences(noDb, racing), /changed while it was being read/)
  })

  it('fails when the rows read do not add up to what the table holds', async () => {
    const short: Read = async (_table, from) => ({ data: from === 0 ? [{ id: 1 }] : [], error: null, count: 3 })
    await assert.rejects(findReferences(noDb, short), /read 1 of 3 rows/)
  })

  it('fails when a table does not say how many rows it holds', async () => {
    const uncounted: Read = async () => ({ data: [], error: null, count: null })
    await assert.rejects(findReferences(noDb, uncounted), /how many rows/)
  })

  it('counts a résumé saved by address only (no publicId) as used', () => {
    const refs = collectReferences({
      resume: { url: 'https://abc.supabase.co/storage/v1/object/public/files/resume/My%20CV-123.pdf', publicId: null },
    })
    assert.deepEqual([...refs], ['resume/My CV-123.pdf'])
  })

  it('only calls a replaced file unused when nothing else on the site points at it', async () => {
    const { page } = fakeRead({
      site_settings: [{ portrait: { publicId: 'esho/main-portrait' } }],
      // A front's copy of a section that still shows an image Main just replaced.
      page_content: [{ front: 'swe', page: 'home', section: 'hero', data: { image: { publicId: 'esho/shared-hero' } } }],
      // An image pasted into an article body.
      posts: [{ body: '![x](https://res.cloudinary.com/demo/image/upload/v1/esho/posts/inline.jpg)' }],
      fronts: [{ settings: { portrait: { publicId: 'esho/shared-portrait' }, resume: { publicId: 'resume/shared.pdf' } } }],
    })
    const unused = await findUnused(noDb, [
      'esho/shared-hero',
      'esho/shared-portrait',
      'esho/posts/inline',
      'resume/shared.pdf',
      'esho/old-hero',
      'esho/old-hero',
      null,
      'resume/old.pdf',
    ], page)
    assert.deepEqual(unused, ['esho/old-hero', 'resume/old.pdf'])
  })

  it('calls nothing unused when the site cannot be read, and does not read at all with nothing to check', async () => {
    const broken: Read = async () => ({ data: null, error: { message: 'down' }, count: null })
    const quiet = console.error
    console.error = () => undefined
    try {
      assert.deepEqual(await findUnused(noDb, ['esho/old-hero'], broken), [])
    } finally {
      console.error = quiet
    }

    const { page, read } = fakeRead({})
    assert.deepEqual(await findUnused(noDb, [null, undefined], page), [])
    assert.deepEqual(read, [])
  })
})

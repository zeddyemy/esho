import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { EMPTY_SOUNDTRACK, SOUNDTRACK_PAGE, toSoundtrack } from '@/lib/soundtrack'
import { toPost } from '@/server/mappers'
import {
  LOOKUP_FAILED,
  LOOKUP_NEEDS_YOUTUBE,
  deletePostWithSoundtrack,
  deleteSoundtrack,
  guessTrackFromVideo,
  loadSoundtrackData,
  lookupSoundtrack,
  pickItunesMatch,
  sanitizeOdesliResponse,
  saveSoundtrack,
  updatePostWithSoundtrack,
} from '@/server/soundtrack'
import type { PostEditableColumns } from '@/server/soundtrack'
import type { Db } from '@/server/supabase'
import type { Tables } from '@/types/database'

const ID = 'dQw4w9WgXcQ'
const POST_ID = '11111111-1111-4111-8111-111111111111'

/* ---------- Fake Supabase query builder that records every call ---------- */

type Call = [string, ...Array<unknown>]

function fakeDb(result: { data?: unknown; error?: { message: string } | null } = {}) {
  const calls: Array<Call> = []
  const builder: Record<string, unknown> = {}
  for (const method of ['from', 'select', 'eq', 'upsert', 'delete', 'maybeSingle']) {
    builder[method] = (...args: Array<unknown>) => {
      calls.push([method, ...args])
      return builder
    }
  }
  builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: result.data ?? null, error: result.error ?? null })
  return { db: builder as unknown as Db, calls }
}

describe('page_content soundtrack persistence', () => {
  const soundtrack = toSoundtrack({
    ...EMPTY_SOUNDTRACK,
    youtubeUrl: `https://youtu.be/${ID}`,
    title: 'Song',
    artist: 'Artist',
  })

  it('upserts one row keyed by page + post id', async () => {
    const { db, calls } = fakeDb()
    await saveSoundtrack(db, POST_ID, soundtrack)
    assert.deepEqual(calls, [
      ['from', 'page_content'],
      [
        'upsert',
        {
          page: SOUNDTRACK_PAGE,
          section: POST_ID,
          data: {
            title: 'Song',
            artist: 'Artist',
            youtubeUrl: `https://www.youtube.com/watch?v=${ID}`,
            spotifyUrl: '',
            appleMusicUrl: '',
            note: '',
          },
        },
        { onConflict: 'page,section' },
      ],
    ])
  })

  it('deletes the row when the soundtrack is cleared', async () => {
    const { db, calls } = fakeDb()
    await saveSoundtrack(db, POST_ID, toSoundtrack(EMPTY_SOUNDTRACK))
    assert.deepEqual(calls, [
      ['from', 'page_content'],
      ['delete'],
      ['eq', 'page', SOUNDTRACK_PAGE],
      ['eq', 'section', POST_ID],
    ])
  })

  it('deleteSoundtrack (used by deletePost) targets only that post', async () => {
    const { db, calls } = fakeDb()
    await deleteSoundtrack(db, POST_ID)
    assert.deepEqual(calls.slice(1), [['delete'], ['eq', 'page', SOUNDTRACK_PAGE], ['eq', 'section', POST_ID]])
  })

  it('surfaces database errors', async () => {
    const { db } = fakeDb({ error: { message: 'permission denied' } })
    await assert.rejects(saveSoundtrack(db, POST_ID, soundtrack), /permission denied/)
    await assert.rejects(deleteSoundtrack(db, POST_ID), /permission denied/)
    await assert.rejects(loadSoundtrackData(db, POST_ID), /permission denied/)
  })

  it('loads and maps the stored row onto the post', async () => {
    const stored = { title: 'Song', artist: 'Artist', youtubeUrl: `https://www.youtube.com/watch?v=${ID}` }
    const { db, calls } = fakeDb({ data: { data: stored } })
    const data = await loadSoundtrackData(db, POST_ID)
    assert.deepEqual(calls, [
      ['from', 'page_content'],
      ['select', 'data'],
      ['eq', 'page', SOUNDTRACK_PAGE],
      ['eq', 'section', POST_ID],
      ['maybeSingle'],
    ])

    const row = {
      id: POST_ID,
      slug: 'post',
      title: 'Post',
      excerpt: 'Excerpt',
      cover: null,
      body: 'Hello',
      tags: [],
      reading_minutes: 1,
      published: true,
      published_at: '2026-12-01T09:00:00.000Z',
      created_at: '2026-12-01T09:00:00.000Z',
      updated_at: '2026-12-01T09:00:00.000Z',
    } as unknown as Tables<'posts'>
    assert.deepEqual(toPost(row, data).soundtrack, { ...stored, spotifyUrl: '', appleMusicUrl: '', note: '' })
    assert.equal(toPost(row).soundtrack, null)
    assert.equal(toPost(row, { title: 'Only a title' }).soundtrack, null)
  })

  it('missing row loads as null', async () => {
    const { db } = fakeDb({ data: null })
    assert.equal(await loadSoundtrackData(db, POST_ID), null)
  })
})

/* ---------- Article + soundtrack consistency ---------- */

type Result = { data?: unknown; error?: { message: string; code?: string } | null }

/**
 * Fake client where each `db.from(...)` chain is one query: chains record
 * their calls and, when awaited, take the next scripted result in order.
 */
function scriptedDb(results: Array<Result>) {
  const chains: Array<Array<Call>> = []
  let next = 0
  const db = {
    from: (table: string) => {
      const calls: Array<Call> = [['from', table]]
      chains.push(calls)
      const chain: Record<string, unknown> = {}
      for (const method of ['select', 'eq', 'update', 'upsert', 'delete', 'maybeSingle']) {
        chain[method] = (...args: Array<unknown>) => {
          calls.push([method, ...args])
          return chain
        }
      }
      chain.then = (resolve: (value: unknown) => unknown) => {
        const result = results[next++] as Result | undefined
        if (!result) throw new Error(`unexpected query: ${JSON.stringify(calls)}`)
        return resolve({ data: result.data ?? null, error: result.error ?? null })
      }
      return chain
    },
  }
  return { db: db as unknown as Db, chains, used: () => next }
}

/** Short label per query: "posts.select", "page_content.upsert", ... */
const labels = (chains: Array<Array<Call>>) =>
  chains.map((calls) => {
    const verb = calls.find(([m]) => m === 'update' || m === 'upsert' || m === 'delete') ?? calls.find(([m]) => m === 'select')
    return `${calls[0][1] as string}.${verb?.[0] ?? '?'}`
  })

describe('updatePostWithSoundtrack', () => {
  const previous: PostEditableColumns = {
    title: 'Old title',
    slug: 'old',
    excerpt: 'Old excerpt',
    cover: null,
    body: 'Old body',
    tags: ['a'],
    reading_minutes: 1,
    published: false,
    published_at: null,
  }
  const next: PostEditableColumns = {
    ...previous,
    title: 'New title',
    published: true,
    published_at: '2026-12-04T09:00:00.000Z',
  }
  const soundtrack = toSoundtrack({ ...EMPTY_SOUNDTRACK, youtubeUrl: `https://youtu.be/${ID}`, title: 'Song', artist: 'Artist' })

  const UPDATED_AT = '2026-12-04T09:00:00.123456+00:00'
  const updatedRow = { id: POST_ID, updated_at: UPDATED_AT }

  it('reads the post, updates it, saves the soundtrack, then checks the post is still there', async () => {
    const { db, chains } = scriptedDb([{ data: previous }, { data: updatedRow }, {}, { data: { id: POST_ID } }])
    assert.deepEqual(await updatePostWithSoundtrack(db, POST_ID, next, soundtrack), { previous })
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update', 'page_content.upsert', 'posts.select'])
    assert.deepEqual(chains[0].slice(1), [
      ['select', 'title, slug, excerpt, cover, body, tags, reading_minutes, published, published_at'],
      ['eq', 'id', POST_ID],
      ['maybeSingle'],
    ])
    assert.deepEqual(chains[1].slice(1), [['update', next], ['eq', 'id', POST_ID], ['select', 'id, updated_at'], ['maybeSingle']])
    assert.deepEqual(chains[3].slice(1), [['select', 'id'], ['eq', 'id', POST_ID], ['maybeSingle']])
  })

  it('clearing the soundtrack needs no re-check (nothing can be orphaned)', async () => {
    const { db, chains } = scriptedDb([{ data: previous }, { data: updatedRow }, {}])
    assert.deepEqual(await updatePostWithSoundtrack(db, POST_ID, next, null), { previous })
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update', 'page_content.delete'])
  })

  it('race: a Delete between the article update and the soundtrack upsert leaves no orphan row', async () => {
    // Save updates posts -> Delete removes the post -> Save upserts the soundtrack -> re-check finds no post.
    const { db, chains } = scriptedDb([{ data: previous }, { data: updatedRow }, {}, { data: null }, {}])
    assert.equal(await updatePostWithSoundtrack(db, POST_ID, next, soundtrack), null)
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update', 'page_content.upsert', 'posts.select', 'page_content.delete'])
    assert.deepEqual(chains[4].slice(1), [['delete'], ['eq', 'page', SOUNDTRACK_PAGE], ['eq', 'section', POST_ID]])
  })

  it('race: a failing orphan cleanup is logged and still answers "not found"', async () => {
    const { db } = scriptedDb([{ data: previous }, { data: updatedRow }, {}, { data: null }, { error: { message: 'cleanup refused' } }])
    assert.equal(await quietly(() => updatePostWithSoundtrack(db, POST_ID, next, soundtrack)), null)
  })

  it('a missing post writes nothing (no orphan soundtrack)', async () => {
    const { db, chains } = scriptedDb([{ data: null }])
    assert.equal(await updatePostWithSoundtrack(db, POST_ID, next, soundtrack), null)
    assert.deepEqual(labels(chains), ['posts.select'])
  })

  it('a post deleted between read and update skips the soundtrack write', async () => {
    const { db, chains } = scriptedDb([{ data: previous }, { data: null }])
    assert.equal(await updatePostWithSoundtrack(db, POST_ID, next, soundtrack), null)
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update'])
  })

  it('restores the previous article when the soundtrack write fails', async () => {
    const { db, chains } = scriptedDb([
      { data: previous },
      { data: updatedRow },
      { error: { message: 'page_content write refused' } },
      {},
    ])
    await assert.rejects(updatePostWithSoundtrack(db, POST_ID, next, soundtrack), /page_content write refused/)
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update', 'page_content.upsert', 'posts.update'])
    // Only restores while the row still carries this Save's updated_at.
    assert.deepEqual(chains[3].slice(1), [['update', previous], ['eq', 'id', POST_ID], ['eq', 'updated_at', UPDATED_AT]])
  })

  it("race: a failed earlier Save's rollback never overwrites a newer Save", async () => {
    // Save 1 updates posts (T1) -> Save 2 updates posts (T2) -> Save 1's soundtrack write fails.
    type Row = PostEditableColumns & { updated_at: string }
    let row: Row = { ...previous, updated_at: 'T0' }
    let clock = 0
    const save2: PostEditableColumns = { ...previous, title: 'Save 2 title' }
    /** Minimal in-memory `posts` table honouring update + eq filters (the trigger bumps updated_at). */
    const postsDb = (onSoundtrack: () => Promise<{ error: { message: string } | null }>) =>
      ({
        from: (table: string) => {
          const filters: Array<[string, unknown]> = []
          let patch: Partial<Row> | null = null
          const chain: Record<string, unknown> = {
            select: () => chain,
            update: (values: Partial<Row>) => ((patch = values), chain),
            upsert: () => chain,
            delete: () => chain,
            eq: (column: string, value: unknown) => (filters.push([column, value]), chain),
            maybeSingle: () => chain,
            then: async (resolve: (value: unknown) => unknown) => {
              if (table === 'page_content') return resolve(await onSoundtrack())
              const matches = filters.every(([column, value]) => column === 'id' || row[column as keyof Row] === value)
              if (patch) {
                if (!matches) return resolve({ data: null, error: null })
                row = { ...row, ...patch, updated_at: `T${++clock}` }
              }
              return resolve({ data: { ...row, id: POST_ID }, error: null })
            },
          }
          return chain
        },
      }) as unknown as Db

    const db = postsDb(async () => {
      // Save 2 lands while Save 1 is writing its soundtrack, then Save 1's write fails.
      row = { ...row, ...save2, updated_at: `T${++clock}` }
      return { error: { message: 'page_content write refused' } }
    })
    await assert.rejects(updatePostWithSoundtrack(db, POST_ID, next, soundtrack), /page_content write refused/)
    assert.equal(row.title, 'Save 2 title')
    assert.equal(row.updated_at, 'T2')
  })

  it('also restores when clearing the soundtrack fails', async () => {
    const { db, chains } = scriptedDb([{ data: previous }, { data: updatedRow }, { error: { message: 'nope' } }, {}])
    await assert.rejects(updatePostWithSoundtrack(db, POST_ID, next, null), /nope/)
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update', 'page_content.delete', 'posts.update'])
  })

  it('a failed article update leaves the soundtrack alone', async () => {
    const { db, chains } = scriptedDb([{ data: previous }, { error: { message: 'dup', code: '23505' } }])
    await assert.rejects(updatePostWithSoundtrack(db, POST_ID, next, soundtrack), /already uses that web address/)
    assert.deepEqual(labels(chains), ['posts.select', 'posts.update'])
  })

  it('a failed read writes nothing', async () => {
    const { db, chains } = scriptedDb([{ error: { message: 'read failed' } }])
    await assert.rejects(updatePostWithSoundtrack(db, POST_ID, next, soundtrack), /read failed/)
    assert.deepEqual(labels(chains), ['posts.select'])
  })
})

describe('deletePostWithSoundtrack', () => {
  const stored = { title: 'Song', artist: 'Artist', youtubeUrl: `https://www.youtube.com/watch?v=${ID}` }

  it('deletes the soundtrack row before the post, then sweeps it once more', async () => {
    const { db, chains } = scriptedDb([{ data: { data: stored } }, {}, {}, {}])
    await deletePostWithSoundtrack(db, POST_ID)
    assert.deepEqual(labels(chains), ['page_content.select', 'page_content.delete', 'posts.delete', 'page_content.delete'])
    assert.deepEqual(chains[2].slice(1), [['delete'], ['eq', 'id', POST_ID]])
    assert.deepEqual(chains[3].slice(1), [['delete'], ['eq', 'page', SOUNDTRACK_PAGE], ['eq', 'section', POST_ID]])
  })

  it('a failed sweep after the post is gone is logged, not thrown', async () => {
    const { db } = scriptedDb([{ data: { data: stored } }, {}, {}, { error: { message: 'sweep refused' } }])
    await quietly(() => deletePostWithSoundtrack(db, POST_ID))
  })

  it('keeps the post when the soundtrack delete fails', async () => {
    const { db, chains } = scriptedDb([{ data: { data: stored } }, { error: { message: 'delete refused' } }])
    await assert.rejects(deletePostWithSoundtrack(db, POST_ID), /delete refused/)
    assert.deepEqual(labels(chains), ['page_content.select', 'page_content.delete'])
  })

  it('puts the soundtrack back when the post delete fails (only while the post exists, never over a newer row)', async () => {
    const { db, chains } = scriptedDb([
      { data: { data: stored } },
      {},
      { error: { message: 'post delete failed' } },
      { data: { id: POST_ID } },
      {},
    ])
    await assert.rejects(deletePostWithSoundtrack(db, POST_ID), /post delete failed/)
    assert.deepEqual(labels(chains), ['page_content.select', 'page_content.delete', 'posts.delete', 'posts.select', 'page_content.upsert'])
    assert.deepEqual(chains[4][1], [
      'upsert',
      { page: SOUNDTRACK_PAGE, section: POST_ID, data: stored },
      { onConflict: 'page,section', ignoreDuplicates: true },
    ])
  })

  it('does not restore the soundtrack when the post is already gone', async () => {
    const { db, chains } = scriptedDb([{ data: { data: stored } }, {}, { error: { message: 'post delete failed' } }, { data: null }])
    await assert.rejects(deletePostWithSoundtrack(db, POST_ID), /post delete failed/)
    assert.deepEqual(labels(chains), ['page_content.select', 'page_content.delete', 'posts.delete', 'posts.select'])
  })

  it('works when the post has no soundtrack', async () => {
    const { db, chains } = scriptedDb([{ data: null }, {}, {}, {}])
    await deletePostWithSoundtrack(db, POST_ID)
    assert.deepEqual(labels(chains), ['page_content.select', 'page_content.delete', 'posts.delete', 'page_content.delete'])
  })
})

/* ---------- Odesli ---------- */

const odesliSample = {
  entityUniqueId: `YOUTUBE_VIDEO::${ID}`,
  userCountry: 'US',
  pageUrl: `https://song.link/y/${ID}`,
  entitiesByUniqueId: {
    [`YOUTUBE_VIDEO::${ID}`]: {
      id: ID,
      type: 'song',
      title: 'Rick Astley - Never Gonna Give You Up (Official Music Video)',
      artistName: 'Rick Astley',
      apiProvider: 'youtube',
    },
    'SPOTIFY_SONG::4PTG3Z6ehGkBFwjybzWkR8': {
      id: '4PTG3Z6ehGkBFwjybzWkR8',
      type: 'song',
      title: 'Never Gonna Give You Up',
      artistName: 'Rick Astley',
      apiProvider: 'spotify',
    },
  },
  linksByPlatform: {
    spotify: {
      url: 'https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8?si=abc',
      entityUniqueId: 'SPOTIFY_SONG::4PTG3Z6ehGkBFwjybzWkR8',
    },
    appleMusic: {
      url: 'https://geo.music.apple.com/us/album/_/1559523357?i=1559523359&mt=1&app=music&ls=1&at=1000lHKX&ct=api_http&itscg=30200&itsct=odsl_m',
      entityUniqueId: 'ITUNES_SONG::1559523359',
    },
    youtube: { url: `https://www.youtube.com/watch?v=${ID}`, entityUniqueId: `YOUTUBE_VIDEO::${ID}` },
    youtubeMusic: { url: `https://music.youtube.com/watch?v=${ID}`, entityUniqueId: `YOUTUBE_VIDEO::${ID}` },
  },
}

describe('sanitizeOdesliResponse', () => {
  it('keeps clean links and the streaming title', () => {
    assert.deepEqual(sanitizeOdesliResponse(odesliSample), {
      youtubeUrl: `https://music.youtube.com/watch?v=${ID}`,
      spotifyUrl: 'https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8',
      appleMusicUrl: 'https://music.apple.com/us/album/_/1559523357?i=1559523359',
      title: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
    })
  })

  it('drops links on hosts outside the allowlist', () => {
    const hostile = {
      linksByPlatform: {
        spotify: { url: 'https://open.spotify.com.evil.com/track/x' },
        appleMusic: { url: 'javascript:alert(1)//music.apple.com' },
        youtubeMusic: { url: `https://evil.com/watch?v=${ID}` },
        youtube: { url: `http://www.youtube.com/watch?v=${ID}` },
      },
    }
    assert.deepEqual(sanitizeOdesliResponse(hostile), {})
    assert.deepEqual(
      sanitizeOdesliResponse({ linksByPlatform: { appleMusic: { url: 'http://geo.music.apple.com/us/album/x/1?i=2' } } }),
      {},
    )
    assert.deepEqual(
      sanitizeOdesliResponse({ linksByPlatform: { appleMusic: { url: 'https://geo.music.apple.com.evil.com/us/album/x/1?i=2' } } }),
      {},
    )
  })

  it('falls back to the YouTube link and cleans titles', () => {
    const result = sanitizeOdesliResponse({
      entityUniqueId: 'main',
      entitiesByUniqueId: { main: { title: `  Song\u0000\nName ${'x'.repeat(300)}`, artistName: 'Artist\u0007' } },
      linksByPlatform: { youtube: { url: `https://youtu.be/${ID}` } },
    })
    assert.equal(result.youtubeUrl, `https://www.youtube.com/watch?v=${ID}`)
    assert.equal(result.artist, 'Artist')
    assert.ok(result.title?.startsWith('Song Name x'))
    assert.equal(result.title?.length, 100)
  })

  it('ignores garbage', () => {
    assert.deepEqual(sanitizeOdesliResponse(null), {})
    assert.deepEqual(sanitizeOdesliResponse('nope'), {})
    assert.deepEqual(sanitizeOdesliResponse([]), {})
    assert.deepEqual(sanitizeOdesliResponse({ linksByPlatform: [], entitiesByUniqueId: 'x' }), {})
    assert.deepEqual(
      sanitizeOdesliResponse({ entityUniqueId: 'm', entitiesByUniqueId: { m: { title: 5, artistName: ['a'] } } }),
      {},
    )
  })
})

type Seen = Array<{ url: string; init?: RequestInit }>

/** Fake fetch: answers by hostname, records each request. */
function fakeFetch(routes: Record<string, () => Response | Promise<Response>>) {
  const seen: Seen = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    seen.push({ url, init })
    const route = routes[new URL(url).hostname] as (() => Response | Promise<Response>) | undefined
    if (!route) throw new Error(`unexpected request to ${url}`)
    return route()
  }) as unknown as typeof fetch
  return { fetchImpl, seen }
}

const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })

const oembedSample = {
  title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
  author_name: 'Rick Astley',
}
const itunesSample = {
  resultCount: 2,
  results: [
    { kind: 'song', trackName: 'Together Forever', artistName: 'Rick Astley', trackViewUrl: 'https://music.apple.com/us/album/x/1?i=2' },
    {
      kind: 'song',
      trackName: 'Never Gonna Give You Up',
      artistName: 'Rick Astley',
      trackViewUrl: 'https://music.apple.com/us/album/never-gonna-give-you-up/1559885420?i=1559885421&uo=4',
    },
  ],
}

async function quietly<T>(run: () => Promise<T>): Promise<T> {
  const original = console.error
  console.error = () => {}
  try {
    return await run()
  } finally {
    console.error = original
  }
}

describe('guessTrackFromVideo / pickItunesMatch', () => {
  it('splits "Artist - Song (Official Video)" and drops noise', () => {
    assert.deepEqual(guessTrackFromVideo(oembedSample.title, 'Rick Astley'), {
      title: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
    })
    assert.deepEqual(guessTrackFromVideo('Midnight City', 'M83 - Topic'), { title: 'Midnight City', artist: 'M83' })
    assert.deepEqual(guessTrackFromVideo('Hello [Official Lyrics]', 'AdeleVEVO'), { title: 'Hello', artist: 'Adele' })
    assert.deepEqual(guessTrackFromVideo("M83 'Midnight City' Official video", 'M83'), { title: 'Midnight City', artist: 'M83' })
  })

  it('only accepts an iTunes song whose artist and title match', () => {
    assert.deepEqual(pickItunesMatch(itunesSample, { title: 'Never Gonna Give You Up', artist: 'Rick Astley' }), {
      title: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
      appleMusicUrl: 'https://music.apple.com/us/album/never-gonna-give-you-up/1559885420?i=1559885421',
    })
    assert.deepEqual(pickItunesMatch(itunesSample, { title: 'Some Other Song', artist: 'Rick Astley' }), {})
    assert.deepEqual(
      pickItunesMatch(
        { results: [{ kind: 'song', trackName: 'Song', artistName: 'Artist', trackViewUrl: 'https://music.apple.com.evil.com/x' }] },
        { title: 'Song', artist: 'Artist' },
      ),
      { title: 'Song', artist: 'Artist' },
    )
    assert.deepEqual(pickItunesMatch({ results: 'nope' }, { title: 'a', artist: 'b' }), {})
  })
})

describe('lookupSoundtrack', () => {
  it('uses Odesli when a key is set, safely, and keeps the pasted YouTube link', async () => {
    const { fetchImpl, seen } = fakeFetch({ 'api.song.link': () => jsonResponse(odesliSample) })
    const result = await lookupSoundtrack(`https://www.youtube.com/watch?v=${ID}&list=PL1&t=30`, { fetchImpl, odesliKey: 'k&y' })
    assert.equal(seen.length, 1)
    assert.equal(
      seen[0].url,
      `https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ID}`)}&key=k%26y`,
    )
    assert.equal(seen[0].init?.redirect, 'error')
    assert.ok(seen[0].init.signal instanceof AbortSignal)
    assert.equal(result.youtubeUrl, `https://www.youtube.com/watch?v=${ID}`)
    assert.equal(result.spotifyUrl, 'https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8')
    assert.equal(result.title, 'Never Gonna Give You Up')
  })

  it('without a key, falls back to YouTube oEmbed + iTunes (no Spotify)', async () => {
    const { fetchImpl, seen } = fakeFetch({
      'www.youtube.com': () => jsonResponse(oembedSample),
      'itunes.apple.com': () => jsonResponse(itunesSample),
    })
    const result = await lookupSoundtrack(`https://music.youtube.com/watch?v=${ID}`, { fetchImpl })
    assert.deepEqual(result, {
      title: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
      appleMusicUrl: 'https://music.apple.com/us/album/never-gonna-give-you-up/1559885420?i=1559885421',
      youtubeUrl: `https://music.youtube.com/watch?v=${ID}`,
    })
    assert.deepEqual(
      seen.map((r) => new URL(r.url).hostname),
      ['www.youtube.com', 'itunes.apple.com'],
    )
    assert.ok(seen.every((r) => r.init?.redirect === 'error' && r.init.signal instanceof AbortSignal))
  })

  it('falls back when Odesli refuses (e.g. 401 PUBLIC_API_ACCESS_DEPRECATED)', async () => {
    const { fetchImpl } = fakeFetch({
      'api.song.link': () => jsonResponse({ statusCode: 401, code: 'PUBLIC_API_ACCESS_DEPRECATED' }, { status: 401 }),
      'www.youtube.com': () => jsonResponse(oembedSample),
      'itunes.apple.com': () => new Response('down', { status: 503 }),
    })
    const result = await quietly(() => lookupSoundtrack(`https://youtu.be/${ID}`, { fetchImpl, odesliKey: 'old' }))
    // iTunes down: still returns the title/artist guessed from YouTube.
    assert.deepEqual(result, { title: 'Never Gonna Give You Up', artist: 'Rick Astley', youtubeUrl: `https://www.youtube.com/watch?v=${ID}` })
  })

  it('Spotify / Apple links need Odesli; without it the owner gets a clear message', async () => {
    const { fetchImpl, seen } = fakeFetch({})
    await assert.rejects(lookupSoundtrack('https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8', { fetchImpl }), (err: Error) => err.message === LOOKUP_NEEDS_YOUTUBE)
    assert.equal(seen.length, 0)
  })

  it('never leaks upstream errors', async () => {
    const failures: Array<() => Response | Promise<Response>> = [
      () => jsonResponse({ error: 'Not Found' }, { status: 404 }),
      () => {
        throw new TypeError('fetch failed: getaddrinfo ENOTFOUND secret-internal-detail')
      },
      () => new Response('<html>not json</html>', { status: 200 }),
      () => new Response('{}', { status: 200, headers: { 'content-length': String(10 * 1024 * 1024) } }),
      () => new Response('x'.repeat(600 * 1024), { status: 200 }),
      () => jsonResponse({ no: 'title' }),
    ]
    await quietly(async () => {
      for (const failure of failures) {
        const { fetchImpl } = fakeFetch({ 'www.youtube.com': failure })
        await assert.rejects(lookupSoundtrack(`https://youtu.be/${ID}`, { fetchImpl }), (err: Error) => err.message === LOOKUP_FAILED)
      }
      const { fetchImpl } = fakeFetch({ 'api.song.link': failures[1] })
      await assert.rejects(
        lookupSoundtrack('https://music.apple.com/us/song/x/1559523359', { fetchImpl, odesliKey: 'k' }),
        (err: Error) => err.message === LOOKUP_FAILED,
      )
    })
  })
})

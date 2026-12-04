import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { EMPTY_SOUNDTRACK, toSoundtrack } from '@/lib/soundtrack'
import { collectPublicIds } from '@/server/cloudinary'
import { toPost, toPostSummary } from '@/server/mappers'
import { collectReferences } from '@/server/media-cleanup'
import {
  LOOKUP_FAILED,
  LOOKUP_NEEDS_YOUTUBE,
  buildPostCoverColumn,
  deletePostRow,
  guessTrackFromVideo,
  lookupSoundtrack,
  pickItunesMatch,
  sanitizeOdesliResponse,
  updatePostRow,
} from '@/server/soundtrack'
import type { PostEditableColumns } from '@/server/soundtrack'
import type { Db } from '@/server/supabase'
import type { ImageAsset } from '@/types'
import type { Json, Tables } from '@/types/database'

const ID = 'dQw4w9WgXcQ'
const POST_ID = '11111111-1111-4111-8111-111111111111'

/* ---------- Storage inside posts.cover ---------- */

const soundtrack = toSoundtrack({
  ...EMPTY_SOUNDTRACK,
  youtubeUrl: `https://youtu.be/${ID}`,
  title: 'Song',
  artist: 'Artist',
  note: 'Why this track',
})
const storedSoundtrack = {
  title: 'Song',
  artist: 'Artist',
  youtubeUrl: `https://www.youtube.com/watch?v=${ID}`,
  spotifyUrl: '',
  appleMusicUrl: '',
  note: 'Why this track',
}
const coverImage: ImageAsset = {
  src: 'https://res.cloudinary.com/demo/image/upload/v1/esho/posts/cover.jpg',
  width: 1600,
  height: 1000,
  alt: 'Cover',
  publicId: 'esho/posts/cover',
}

const postRow = (cover: unknown) =>
  ({
    id: POST_ID,
    slug: 'post',
    title: 'Post',
    excerpt: 'Excerpt',
    cover,
    body: 'Hello',
    tags: [],
    reading_minutes: 1,
    published: true,
    published_at: '2026-12-01T09:00:00.000Z',
    created_at: '2026-12-01T09:00:00.000Z',
    updated_at: '2026-12-01T09:00:00.000Z',
  }) as unknown as Tables<'posts'>

/** Stores and reads back, as the database would (JSON round-trip). */
const roundTrip = (cover: Json | null) => toPost(postRow(JSON.parse(JSON.stringify(cover)) as unknown))

describe('buildPostCoverColumn + toPost / toPostSummary', () => {
  it('cover only', () => {
    const column = buildPostCoverColumn(coverImage, true, null)
    assert.deepEqual(column, { ...coverImage, useAsOg: true })
    const post = roundTrip(column)
    assert.deepEqual(post.cover, coverImage)
    assert.equal(post.useCoverAsOg, true)
    assert.equal(post.soundtrack, null)
  })

  it('soundtrack only: no `src`, so it never reads as a cover', () => {
    const column = buildPostCoverColumn(null, true, soundtrack)
    assert.deepEqual(column, { soundtrack: storedSoundtrack })
    const post = roundTrip(column)
    assert.equal(post.cover, null)
    assert.equal(post.useCoverAsOg, false)
    assert.deepEqual(post.soundtrack, storedSoundtrack)
  })

  it('cover + OG flag + soundtrack', () => {
    const column = buildPostCoverColumn(coverImage, true, soundtrack)
    assert.deepEqual(column, { ...coverImage, useAsOg: true, soundtrack: storedSoundtrack })
    const post = roundTrip(column)
    // `image()` keeps only image fields: no `useAsOg` or `soundtrack` leaks into the cover.
    assert.deepEqual(post.cover, coverImage)
    assert.equal(post.useCoverAsOg, true)
    assert.deepEqual(post.soundtrack, storedSoundtrack)
  })

  it('neither -> null (a blank cover src counts as no cover)', () => {
    assert.equal(buildPostCoverColumn(null, false, null), null)
    assert.equal(buildPostCoverColumn({ ...coverImage, src: '  ' }, true, null), null)
    assert.deepEqual(buildPostCoverColumn({ ...coverImage, src: '' }, true, soundtrack), { soundtrack: storedSoundtrack })
    const post = roundTrip(null)
    assert.equal(post.cover, null)
    assert.equal(post.soundtrack, null)
  })

  it('summaries never carry the soundtrack', () => {
    const summary = toPostSummary(postRow(buildPostCoverColumn(coverImage, false, soundtrack)))
    assert.equal('soundtrack' in summary, false)
    assert.deepEqual(summary.cover, coverImage)
    assert.equal(summary.useCoverAsOg, false)
  })

  it('malformed cover or soundtrack data reads as none', () => {
    for (const cover of ['song', 42, [coverImage], { src: 7 }, { soundtrack: 'song' }, { soundtrack: [storedSoundtrack] }]) {
      const post = toPost(postRow(cover))
      assert.equal(post.soundtrack, null, JSON.stringify(cover))
    }
    assert.equal(toPost(postRow({ soundtrack: { title: 'Only a title' } })).soundtrack, null)
    assert.equal(toPost(postRow({ soundtrack: { ...storedSoundtrack, youtubeUrl: 'https://evil.com/watch?v=x' } })).soundtrack, null)
    // A tampered soundtrack does not break the cover next to it.
    const post = toPost(postRow({ ...coverImage, soundtrack: { title: 42 } }))
    assert.deepEqual(post.cover, coverImage)
    assert.equal(post.soundtrack, null)
  })

  it('image cleanup only sees the cover publicId (the soundtrack holds no uploads)', () => {
    const both = buildPostCoverColumn(coverImage, true, soundtrack)
    assert.deepEqual([...collectPublicIds({ cover: both })], ['esho/posts/cover'])
    assert.deepEqual([...collectPublicIds({ cover: buildPostCoverColumn(null, false, soundtrack) })], [])
    assert.deepEqual([...collectReferences(both)].sort(), ['esho/posts/cover'])
    assert.deepEqual([...collectReferences(buildPostCoverColumn(null, false, soundtrack))], [])
  })
})

/* ---------- Single-table article writes ---------- */

type Call = [string, ...Array<unknown>]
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

describe('updatePostRow', () => {
  const columns: PostEditableColumns = {
    title: 'New title',
    slug: 'new',
    excerpt: 'Excerpt',
    cover: buildPostCoverColumn(coverImage, false, soundtrack),
    body: 'Body',
    tags: ['a'],
    reading_minutes: 1,
    published: true,
    published_at: '2026-12-04T09:00:00.000Z',
  }
  const previousCover = { ...coverImage, publicId: 'esho/posts/old' }

  it('reads the old cover, then saves everything (soundtrack included) in one UPDATE on posts', async () => {
    const { db, chains } = scriptedDb([{ data: { cover: previousCover } }, { data: { id: POST_ID } }])
    assert.deepEqual(await updatePostRow(db, POST_ID, columns), { previousCover })
    assert.deepEqual(chains, [
      [['from', 'posts'], ['select', 'cover'], ['eq', 'id', POST_ID], ['maybeSingle']],
      [['from', 'posts'], ['update', columns], ['eq', 'id', POST_ID], ['select', 'id'], ['maybeSingle']],
    ])
    assert.ok(chains.every((calls) => calls[0][1] === 'posts'), 'only the posts table is touched')
  })

  it('a missing post writes nothing', async () => {
    const { db, chains } = scriptedDb([{ data: null }])
    assert.equal(await updatePostRow(db, POST_ID, columns), null)
    assert.equal(chains.length, 1)
  })

  it('a post deleted between the read and the update answers "not found"', async () => {
    const { db } = scriptedDb([{ data: { cover: null } }, { data: null }])
    assert.equal(await updatePostRow(db, POST_ID, columns), null)
  })

  it('surfaces database errors (friendly slug clash message)', async () => {
    const { db: readFails } = scriptedDb([{ error: { message: 'permission denied' } }])
    await assert.rejects(updatePostRow(readFails, POST_ID, columns), /permission denied/)
    const { db: clash } = scriptedDb([{ data: { cover: null } }, { error: { message: 'duplicate', code: '23505' } }])
    await assert.rejects(updatePostRow(clash, POST_ID, columns), /already uses that web address/)
  })
})

describe('deletePostRow', () => {
  it('deletes the post (and so its soundtrack) in one DELETE and returns the old cover for cleanup', async () => {
    const cover = buildPostCoverColumn(coverImage, true, soundtrack)
    const { db, chains } = scriptedDb([{ data: { cover } }, {}])
    assert.deepEqual(await deletePostRow(db, POST_ID), { cover })
    assert.deepEqual(chains, [
      [['from', 'posts'], ['select', 'cover'], ['eq', 'id', POST_ID], ['maybeSingle']],
      [['from', 'posts'], ['delete'], ['eq', 'id', POST_ID]],
    ])
  })

  it('a missing post is a no-op', async () => {
    const { db } = scriptedDb([{ data: null }, {}])
    assert.equal(await deletePostRow(db, POST_ID), null)
  })

  it('surfaces delete errors', async () => {
    const { db } = scriptedDb([{ data: { cover: null } }, { error: { message: 'permission denied' } }])
    await assert.rejects(deletePostRow(db, POST_ID), /permission denied/)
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

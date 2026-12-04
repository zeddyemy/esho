/**
 * Per-article soundtrack storage and the Auto-fill link lookup. Server-only.
 *
 * Storage needs no migration: each soundtrack is one `page_content` row
 * (`page = 'post-soundtrack'`, `section = post id`). No row = no soundtrack.
 * `page_content` is publicly readable; a soundtrack is non-sensitive and the
 * public site only reads it for published posts.
 */
import {
  SOUNDTRACK_LIMITS,
  SOUNDTRACK_PAGE,
  isAppleMusicUrl,
  isSpotifyUrl,
  parseYouTubeUrl,
  youtubeTrackUrl,
} from '@/lib/soundtrack'
import { friendlyDbError } from '@/server/functions/admin/helpers'
import type { Db } from '@/server/supabase'
import type { PostSoundtrack } from '@/types'
import type { Json, Tables } from '@/types/database'

/* ---------- Storage ---------- */

/** Reads a post's stored soundtrack data (raw; map it with `readSoundtrack`). Throws on database errors. */
export async function loadSoundtrackData(db: Db, postId: string): Promise<unknown> {
  const { data, error } = await db
    .from('page_content')
    .select('data')
    .eq('page', SOUNDTRACK_PAGE)
    .eq('section', postId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.data ?? null
}

/** Saves the soundtrack, or deletes its row when there is none. */
export async function saveSoundtrack(db: Db, postId: string, soundtrack: PostSoundtrack | null): Promise<void> {
  if (!soundtrack) return deleteSoundtrack(db, postId)
  const { error } = await db
    .from('page_content')
    .upsert({ page: SOUNDTRACK_PAGE, section: postId, data: { ...soundtrack } }, { onConflict: 'page,section' })
  if (error) throw new Error(error.message)
}

export async function deleteSoundtrack(db: Db, postId: string): Promise<void> {
  const { error } = await db.from('page_content').delete().eq('page', SOUNDTRACK_PAGE).eq('section', postId)
  if (error) throw new Error(error.message)
}

/* ---------- Article + soundtrack writes (kept consistent) ---------- */

/** Every `posts` column the article editor can change. */
const POST_EDITABLE_COLUMNS = 'title, slug, excerpt, cover, body, tags, reading_minutes, published, published_at'

export type PostEditableColumns = Pick<
  Tables<'posts'>,
  'title' | 'slug' | 'excerpt' | 'cover' | 'body' | 'tags' | 'reading_minutes' | 'published' | 'published_at'
>

/**
 * Saves an article and its soundtrack together. Returns the previous column
 * values, or `null` when the post no longer exists (the caller answers 404).
 *
 * Without a transaction (zero-migration storage), concurrent Saves and Deletes
 * are made safe like this:
 * - If the soundtrack write fails, the article's previous columns are restored,
 *   but only while `updated_at` still matches this Save's update, so a failed
 *   older Save never overwrites a newer one.
 * - After writing a soundtrack row, the post is checked again. If a Delete
 *   removed it meanwhile, the row is removed too (no orphan) and `null` is
 *   returned. `deletePostWithSoundtrack` sweeps once more after deleting the
 *   post, which covers the other ordering.
 */
export async function updatePostWithSoundtrack(
  db: Db,
  postId: string,
  columns: PostEditableColumns,
  soundtrack: PostSoundtrack | null,
): Promise<{ previous: PostEditableColumns } | null> {
  const { data: previous, error: readError } = await db
    .from('posts')
    .select(POST_EDITABLE_COLUMNS)
    .eq('id', postId)
    .maybeSingle()
  if (readError) throw new Error(readError.message)
  if (!previous) return null

  const { data: updated, error } = await db
    .from('posts')
    .update(columns)
    .eq('id', postId)
    .select('id, updated_at')
    .maybeSingle()
  if (error) throw friendlyDbError(error, 'article')
  if (!updated) return null

  try {
    await saveSoundtrack(db, postId, soundtrack)
  } catch (err) {
    // `updated_at` is bumped by a trigger on every update: if another Save ran since, leave its values alone.
    const { error: restoreError } = await db
      .from('posts')
      .update(previous)
      .eq('id', postId)
      .eq('updated_at', updated.updated_at)
    if (restoreError) console.error('[soundtrack] could not restore the article after a failed save', restoreError.message)
    throw err
  }

  if (soundtrack) {
    const { data: stillThere, error: checkError } = await db.from('posts').select('id').eq('id', postId).maybeSingle()
    if (checkError) throw new Error(checkError.message)
    if (!stillThere) {
      try {
        await deleteSoundtrack(db, postId)
      } catch (err) {
        console.error('[soundtrack] could not remove the soundtrack of a deleted post', err instanceof Error ? err.message : err)
      }
      return null
    }
  }
  return { previous }
}

/**
 * Deletes the soundtrack row first (so no public orphan can be left behind),
 * then the post, then sweeps the soundtrack row once more in case a concurrent
 * Save wrote it in between. If the soundtrack delete fails, the post is
 * untouched and the owner can retry. If the post delete fails, the soundtrack
 * is put back (only while the post exists, and never over a newer row).
 */
export async function deletePostWithSoundtrack(db: Db, postId: string): Promise<void> {
  const stored = await loadSoundtrackData(db, postId)
  await deleteSoundtrack(db, postId)
  const { error } = await db.from('posts').delete().eq('id', postId)
  if (!error) {
    try {
      await deleteSoundtrack(db, postId)
    } catch (err) {
      console.error('[soundtrack] could not sweep the soundtrack after deleting the post', err instanceof Error ? err.message : err)
    }
    return
  }
  if (stored) {
    const { data: post, error: checkError } = await db.from('posts').select('id').eq('id', postId).maybeSingle()
    if (checkError) console.error('[soundtrack] could not check the post before restoring its soundtrack', checkError.message)
    else if (post) {
      const { error: restoreError } = await db
        .from('page_content')
        .upsert(
          { page: SOUNDTRACK_PAGE, section: postId, data: stored as Json },
          { onConflict: 'page,section', ignoreDuplicates: true },
        )
      if (restoreError) console.error('[soundtrack] could not restore the soundtrack after a failed delete', restoreError.message)
    }
  }
  throw friendlyDbError(error, 'article')
}

/* ---------- Auto-fill lookup (Odesli / song.link, keyless fallback) ---------- */

export interface SoundtrackLookup {
  title?: string
  artist?: string
  youtubeUrl?: string
  spotifyUrl?: string
  appleMusicUrl?: string
}

/** Shown to the owner for any lookup failure; upstream details stay in the server log. */
export const LOOKUP_FAILED = 'Could not find links for that song right now. You can still fill them in by hand.'

const ODESLI_ENDPOINT = 'https://api.song.link/v1-alpha.1/links'
const LOOKUP_TIMEOUT_MS = 6000
const MAX_RESPONSE_BYTES = 512 * 1024

/** Apple affiliate / app-launch params Odesli adds; dropped so the saved link is clean. */
const APPLE_JUNK_PARAMS = ['at', 'ct', 'app', 'itscg', 'itsct', 'mt', 'ls', 'uo']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** Trims, strips control characters and clamps to `max` without splitting surrogate pairs. */
function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  return Array.from(text).slice(0, max).join('').trim()
}

function cleanSpotify(value: unknown): string | undefined {
  if (typeof value !== 'string' || !isSpotifyUrl(value)) return undefined
  const url = new URL(value.trim())
  url.search = ''
  url.hash = ''
  return url.toString()
}

/** Odesli returns geo.music.apple.com links; rewrite to music.apple.com, then apply the strict check. */
function cleanAppleMusic(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return undefined
  }
  if (url.protocol === 'https:' && url.hostname.toLowerCase() === 'geo.music.apple.com') url.hostname = 'music.apple.com'
  for (const param of APPLE_JUNK_PARAMS) url.searchParams.delete(param)
  url.hash = ''
  const next = url.toString()
  return next.length <= SOUNDTRACK_LIMITS.url && isAppleMusicUrl(next) ? next : undefined
}

function cleanYouTube(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const track = parseYouTubeUrl(value)
  return track ? youtubeTrackUrl(track) : undefined
}

function platformUrl(links: Record<string, unknown>, platform: string): unknown {
  const entry = links[platform]
  return isRecord(entry) ? entry.url : undefined
}

function platformEntity(response: Record<string, unknown>, links: Record<string, unknown>, platform: string) {
  const entities = isRecord(response.entitiesByUniqueId) ? response.entitiesByUniqueId : {}
  const entry = links[platform]
  const id = isRecord(entry) && typeof entry.entityUniqueId === 'string' ? entry.entityUniqueId : undefined
  const entity = id ? entities[id] : undefined
  return isRecord(entity) ? entity : undefined
}

/**
 * Keeps only what the editor needs from an Odesli response, with every link
 * re-checked against the strict host allowlist. Unknown or hostile data is dropped.
 */
export function sanitizeOdesliResponse(response: unknown): SoundtrackLookup {
  if (!isRecord(response)) return {}
  const links = isRecord(response.linksByPlatform) ? response.linksByPlatform : {}

  const result: SoundtrackLookup = {}
  const youtubeUrl = cleanYouTube(platformUrl(links, 'youtubeMusic')) ?? cleanYouTube(platformUrl(links, 'youtube'))
  const spotifyUrl = cleanSpotify(platformUrl(links, 'spotify'))
  const appleMusicUrl = cleanAppleMusic(platformUrl(links, 'appleMusic'))
  if (youtubeUrl) result.youtubeUrl = youtubeUrl
  if (spotifyUrl) result.spotifyUrl = spotifyUrl
  if (appleMusicUrl) result.appleMusicUrl = appleMusicUrl

  // Streaming catalogues have cleaner titles than YouTube ("Artist - Song (Official Video)").
  const entities = isRecord(response.entitiesByUniqueId) ? response.entitiesByUniqueId : {}
  const main = typeof response.entityUniqueId === 'string' ? entities[response.entityUniqueId] : undefined
  const candidates = [
    platformEntity(response, links, 'spotify'),
    platformEntity(response, links, 'appleMusic'),
    isRecord(main) ? main : undefined,
    platformEntity(response, links, 'youtubeMusic'),
    platformEntity(response, links, 'youtube'),
  ]
  for (const entity of candidates) {
    if (!entity) continue
    const title = cleanText(entity.title, SOUNDTRACK_LIMITS.title)
    const artist = cleanText(entity.artistName, SOUNDTRACK_LIMITS.artist)
    if (title && artist) {
      result.title = title
      result.artist = artist
      break
    }
  }
  return result
}

async function readBoundedJson(response: Response): Promise<unknown> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > MAX_RESPONSE_BYTES) throw new Error(`response too large (${declared} bytes)`)
  if (!response.body) throw new Error('empty response')
  const reader = response.body.getReader()
  const chunks: Array<Uint8Array> = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel()
      throw new Error('response too large')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return JSON.parse(new TextDecoder().decode(bytes))
}

/** GET a fixed upstream endpoint: no redirects, 6 s timeout, bounded JSON body. */
async function fetchJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`${new URL(url).hostname} status ${response.status}`)
  }
  return readBoundedJson(response)
}

/* ---------- Keyless fallback: YouTube oEmbed + iTunes Search ---------- */

const NOISE_IN_BRACKETS =
  /\s*[([][^)\]]*\b(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|4k|hd|mv|m\/v|live)\b[^)\]]*[)\]]/gi

/** "Artist - Song (Official Video)" by "ArtistVEVO" -> { artist: 'Artist', title: 'Song' }. */
export function guessTrackFromVideo(videoTitle: string, channel: string): { title?: string; artist?: string } {
  let title = videoTitle.replace(NOISE_IN_BRACKETS, '').trim()
  let artist = channel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim()
  title = title.replace(/\s+official\s+(music\s+|lyric\s+)?(video|audio)\s*$/i, '').trim()
  const dash = /^(.+?)\s+[-\u2013\u2014]\s+(.+)$/.exec(title)
  if (dash) {
    artist = dash[1].trim()
    title = dash[2].trim()
  } else if (artist && title.toLowerCase().startsWith(`${artist.toLowerCase()} `)) {
    // "M83 'Midnight City'" by M83
    title = title.slice(artist.length).trim()
  }
  title = title.replace(/^["'\u2018\u201c](.+)["'\u2019\u201d]$/, '$1').trim()
  return {
    title: cleanText(title, SOUNDTRACK_LIMITS.title),
    artist: cleanText(artist, SOUNDTRACK_LIMITS.artist),
  }
}

const loose = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

const looselyMatches = (a: string, b: string) => {
  const x = loose(a)
  const y = loose(b)
  return Boolean(x && y) && (x.includes(y) || y.includes(x))
}

/** Picks the first iTunes song whose artist and title both match the guess (avoids wrong songs). */
export function pickItunesMatch(response: unknown, guess: { title: string; artist: string }): SoundtrackLookup {
  if (!isRecord(response) || !Array.isArray(response.results)) return {}
  for (const item of response.results) {
    if (!isRecord(item) || item.kind !== 'song') continue
    const title = cleanText(item.trackName, SOUNDTRACK_LIMITS.title)
    const artist = cleanText(item.artistName, SOUNDTRACK_LIMITS.artist)
    if (!title || !artist || !looselyMatches(artist, guess.artist) || !looselyMatches(title, guess.title)) continue
    const appleMusicUrl = cleanAppleMusic(item.trackViewUrl)
    return appleMusicUrl ? { title, artist, appleMusicUrl } : { title, artist }
  }
  return {}
}

async function keylessLookup(videoId: string, fetchImpl: typeof fetch): Promise<SoundtrackLookup> {
  const watchUrl = youtubeTrackUrl({ videoId, music: false })
  const oembed = await fetchJson(fetchImpl, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`)
  if (!isRecord(oembed) || typeof oembed.title !== 'string') throw new Error('oEmbed returned no title')
  const guess = guessTrackFromVideo(oembed.title, typeof oembed.author_name === 'string' ? oembed.author_name : '')
  const result: SoundtrackLookup = { ...guess }
  if (!guess.title || !guess.artist) return result
  try {
    const term = encodeURIComponent(`${guess.artist} ${guess.title}`)
    const search = await fetchJson(fetchImpl, `https://itunes.apple.com/search?media=music&entity=song&limit=5&term=${term}`)
    Object.assign(result, pickItunesMatch(search, { title: guess.title, artist: guess.artist }))
  } catch (err) {
    console.error('[soundtrack] iTunes search failed', err instanceof Error ? err.message : err)
  }
  return result
}

/** For Spotify or Apple Music links when Odesli is unavailable. */
export const LOOKUP_NEEDS_YOUTUBE =
  'Auto-fill starts from a YouTube Music or YouTube link. Paste one, or fill the other links in by hand.'

/**
 * Looks up matching links and the song title/artist. `url` must already be
 * validated (`isSoundtrackLookupUrl`).
 *
 * - With `odesliKey`: Odesli (song.link) finds YouTube, Spotify and Apple Music links.
 * - Without a key (Odesli closed keyless access on 2026-07-31), or if Odesli fails,
 *   a YouTube link falls back to YouTube oEmbed + iTunes Search (title, artist,
 *   Apple Music). Spotify then stays manual.
 *
 * Throws a friendly message on failure; upstream details only go to the server log.
 */
export async function lookupSoundtrack(
  url: string,
  options: { fetchImpl?: typeof fetch; odesliKey?: string } = {},
): Promise<SoundtrackLookup> {
  const fetchImpl = options.fetchImpl ?? fetch
  const youtube = parseYouTubeUrl(url)
  const query = youtube ? youtubeTrackUrl(youtube) : url.trim()

  if (options.odesliKey) {
    try {
      const endpoint = `${ODESLI_ENDPOINT}?url=${encodeURIComponent(query)}&key=${encodeURIComponent(options.odesliKey)}`
      const result = sanitizeOdesliResponse(await fetchJson(fetchImpl, endpoint))
      // Keep the link the owner pasted when it was a YouTube one.
      if (youtube) result.youtubeUrl = query
      if (result.spotifyUrl || result.appleMusicUrl || !youtube) return result
    } catch (err) {
      console.error('[soundtrack] Odesli lookup failed', err instanceof Error ? err.message : err)
      if (!youtube) throw new Error(LOOKUP_FAILED)
    }
  }

  if (!youtube) throw new Error(LOOKUP_NEEDS_YOUTUBE)
  try {
    return { ...(await keylessLookup(youtube.videoId, fetchImpl)), youtubeUrl: query }
  } catch (err) {
    console.error('[soundtrack] lookup failed', err instanceof Error ? err.message : err)
    throw new Error(LOOKUP_FAILED)
  }
}

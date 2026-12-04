/**
 * Per-article soundtrack: URL parsing and validation shared by the admin
 * form, the server and the public player.
 *
 * Client-safe and dependency-free (no zod), so the public post page can use
 * it without pulling admin code into its bundle.
 */
import type { PostSoundtrack } from '@/types'

export const SOUNDTRACK_LIMITS = { title: 100, artist: 100, note: 180, url: 300 } as const

export const SOUNDTRACK_FIELDS = ['youtubeUrl', 'title', 'artist', 'note', 'spotifyUrl', 'appleMusicUrl'] as const

export type SoundtrackField = (typeof SOUNDTRACK_FIELDS)[number]

/** Form shape: every field is a string, '' when unused. */
export type SoundtrackFields = Record<SoundtrackField, string>

export const EMPTY_SOUNDTRACK: SoundtrackFields = {
  youtubeUrl: '',
  title: '',
  artist: '',
  note: '',
  spotifyUrl: '',
  appleMusicUrl: '',
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const YOUTUBE_MUSIC_HOST = 'music.youtube.com'
const YOUTU_BE_HOST = 'youtu.be'

/** Parses an https URL with no credentials and no custom port. */
function parseStrictHttps(input: string): URL | null {
  const value = input.trim()
  if (!value || value.length > SOUNDTRACK_LIMITS.url) return null
  // Reject ASCII control chars / whitespace (WHATWG URL strips \t, \r, \n before parsing)
  // and require a plain ASCII hostname right after `https://` (no extra slashes, userinfo,
  // or custom port). Bare trailing `?` and `#` remain allowed.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x20\x7f]/.test(value)) return null
  if (!/^https:\/\/[A-Za-z0-9.-]+(?:[/?#]|$)/i.test(value)) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port) return null
    // Same check on the serialized authority (ends at the first `/`, `?` or `#`). Hostnames
    // cannot contain `@`, so an `@` there means userinfo. Bare trailing `?` / `#` stay valid.
    const authority = url.href.slice('https://'.length).split(/[/?#]/, 1)[0]
    if (authority.includes('@')) return null
    return url
  } catch {
    return null
  }
}

export interface YouTubeTrack {
  videoId: string
  /** true for music.youtube.com links. */
  music: boolean
}

/**
 * Accepts only:
 * - https://music.youtube.com/watch?v=ID
 * - https://(www.|m.)youtube.com/watch?v=ID
 * - https://(www.|m.)youtube.com/shorts/ID
 * - https://youtu.be/ID
 * where ID is exactly 11 characters of [A-Za-z0-9_-].
 */
export function parseYouTubeUrl(input: string): YouTubeTrack | null {
  const url = parseStrictHttps(input)
  if (!url) return null
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)

  if (host === YOUTU_BE_HOST) {
    const id = segments.length === 1 ? segments[0] : ''
    return VIDEO_ID.test(id) ? { videoId: id, music: false } : null
  }

  const music = host === YOUTUBE_MUSIC_HOST
  if (!music && !YOUTUBE_HOSTS.has(host)) return null

  if (url.pathname === '/watch') {
    const id = url.searchParams.get('v') ?? ''
    return VIDEO_ID.test(id) ? { videoId: id, music } : null
  }
  if (!music && segments.length === 2 && segments[0] === 'shorts') {
    return VIDEO_ID.test(segments[1]) ? { videoId: segments[1], music: false } : null
  }
  return null
}

/** Rebuilds a clean link from a parsed track (drops playlists, tracking params, etc.). */
export function youtubeTrackUrl(track: YouTubeTrack): string {
  return track.music
    ? `https://music.youtube.com/watch?v=${track.videoId}`
    : `https://www.youtube.com/watch?v=${track.videoId}`
}

/** `/track/<22-char base62 id>`, optionally after `/intl-<locale>`, optional trailing slash. */
const SPOTIFY_TRACK_PATH = /^\/(?:intl-[a-z]{2}(?:-[a-z0-9]{2,4})?\/)?track\/[A-Za-z0-9]{22}\/?$/i
/** `/<country>/song/<slug>/<id>`. */
const APPLE_SONG_PATH = /^\/[a-z]{2}\/song\/[^/]+\/\d+\/?$/i
/** `/<country>/album/<slug>/<id>`; only a song when `?i=<track id>` is present. */
const APPLE_ALBUM_PATH = /^\/[a-z]{2}\/album\/[^/]+\/\d+\/?$/i

/** Spotify song links only: `https://open.spotify.com/(intl-xx/)track/<id>`. */
export function isSpotifyUrl(input: string): boolean {
  const url = parseStrictHttps(input)
  return Boolean(url && url.hostname.toLowerCase() === 'open.spotify.com' && SPOTIFY_TRACK_PATH.test(url.pathname))
}

/**
 * Apple Music song links only:
 * `https://music.apple.com/<cc>/song/<slug>/<id>` or
 * `https://music.apple.com/<cc>/album/<slug>/<id>?i=<track id>`.
 */
export function isAppleMusicUrl(input: string): boolean {
  const url = parseStrictHttps(input)
  if (!url || url.hostname.toLowerCase() !== 'music.apple.com') return false
  if (APPLE_SONG_PATH.test(url.pathname)) return true
  return APPLE_ALBUM_PATH.test(url.pathname) && /^\d+$/.test(url.searchParams.get('i') ?? '')
}

/** Links the Auto-fill lookup accepts as a starting point. */
export function isSoundtrackLookupUrl(input: string): boolean {
  return Boolean(parseYouTubeUrl(input)) || isSpotifyUrl(input) || isAppleMusicUrl(input)
}

/** True when at least one soundtrack field has text. */
export function hasSoundtrackInput(fields: SoundtrackFields): boolean {
  return SOUNDTRACK_FIELDS.some((key) => fields[key].trim() !== '')
}

/** Per-field problems with a soundtrack form. Empty object = valid (including fully empty). */
export function soundtrackErrors(fields: SoundtrackFields): Partial<Record<SoundtrackField, string>> {
  const errors: Partial<Record<SoundtrackField, string>> = {}
  if (!hasSoundtrackInput(fields)) return errors
  const v = (key: SoundtrackField) => fields[key].trim()

  if (!v('youtubeUrl')) errors.youtubeUrl = 'Add a YouTube Music or YouTube link for the song'
  else if (!parseYouTubeUrl(v('youtubeUrl')))
    errors.youtubeUrl = 'Use a song link from music.youtube.com, youtube.com or youtu.be'
  if (!v('title')) errors.title = 'Add the song title'
  else if (v('title').length > SOUNDTRACK_LIMITS.title) errors.title = `Keep it under ${SOUNDTRACK_LIMITS.title} characters`
  if (!v('artist')) errors.artist = 'Add the artist'
  else if (v('artist').length > SOUNDTRACK_LIMITS.artist) errors.artist = `Keep it under ${SOUNDTRACK_LIMITS.artist} characters`
  if (v('note').length > SOUNDTRACK_LIMITS.note) errors.note = `Keep it under ${SOUNDTRACK_LIMITS.note} characters`
  if (v('spotifyUrl') && !isSpotifyUrl(v('spotifyUrl'))) errors.spotifyUrl = 'Use a Spotify song link (https://open.spotify.com/track/…)'
  if (v('appleMusicUrl') && !isAppleMusicUrl(v('appleMusicUrl')))
    errors.appleMusicUrl = 'Use an Apple Music song link (https://music.apple.com/…)'
  return errors
}

/**
 * Turns form fields into the stored soundtrack: `null` when every field is
 * empty or anything is invalid, otherwise trimmed values with a clean YouTube link.
 */
export function toSoundtrack(fields: SoundtrackFields): PostSoundtrack | null {
  if (!hasSoundtrackInput(fields) || Object.keys(soundtrackErrors(fields)).length) return null
  const track = parseYouTubeUrl(fields.youtubeUrl)
  if (!track) return null
  return {
    title: fields.title.trim(),
    artist: fields.artist.trim(),
    youtubeUrl: youtubeTrackUrl(track),
    spotifyUrl: fields.spotifyUrl.trim(),
    appleMusicUrl: fields.appleMusicUrl.trim(),
    note: fields.note.trim(),
  }
}

/** Reads a stored soundtrack (`posts.cover.soundtrack`) defensively; anything malformed becomes `null`. */
export function readSoundtrack(data: unknown): PostSoundtrack | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const record = data as Record<string, unknown>
  const fields = { ...EMPTY_SOUNDTRACK }
  for (const key of SOUNDTRACK_FIELDS) {
    const value = record[key]
    if (value == null) continue
    if (typeof value !== 'string') return null
    fields[key] = value
  }
  return toSoundtrack(fields)
}

/** Form fields for an existing soundtrack (or empty ones). */
export function soundtrackFields(soundtrack: PostSoundtrack | null): SoundtrackFields {
  return soundtrack ? { ...EMPTY_SOUNDTRACK, ...soundtrack } : { ...EMPTY_SOUNDTRACK }
}

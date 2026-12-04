import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { postSchema, soundtrackLookupSchema, soundtrackSchema } from '@/lib/schemas/catalog'
import {
  EMPTY_SOUNDTRACK,
  isAppleMusicUrl,
  isSoundtrackLookupUrl,
  isSpotifyUrl,
  parseYouTubeUrl,
  readSoundtrack,
  soundtrackErrors,
  soundtrackFields,
  toSoundtrack,
} from '@/lib/soundtrack'

const ID = 'dQw4w9WgXcQ'

describe('parseYouTubeUrl', () => {
  it('accepts YouTube Music, YouTube, youtu.be and Shorts links', () => {
    assert.deepEqual(parseYouTubeUrl(`https://music.youtube.com/watch?v=${ID}&feature=share`), { videoId: ID, music: true })
    assert.deepEqual(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&list=PL123`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://youtube.com/watch?v=${ID}`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://m.youtube.com/watch?v=${ID}`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://youtu.be/${ID}?si=abc`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://www.youtube.com/shorts/${ID}`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`  https://WWW.YOUTUBE.COM/watch?v=${ID}  `), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl('https://youtu.be/a-b_C1d2E3f'), { videoId: 'a-b_C1d2E3f', music: false })
  })

  it('rejects spoofed and look-alike hosts', () => {
    for (const url of [
      `https://youtube.com.evil.com/watch?v=${ID}`,
      `https://evilyoutube.com/watch?v=${ID}`,
      `https://music.youtube.com.attacker.net/watch?v=${ID}`,
      `https://youtu.be.evil.com/${ID}`,
      `https://notyoutu.be/${ID}`,
      `https://youtube.com@evil.com/watch?v=${ID}`,
      `https://user:pass@www.youtube.com/watch?v=${ID}`,
      `https://evil.com/watch?v=${ID}&u=youtube.com`,
      `https://www.youtube-nocookie.com/watch?v=${ID}`,
      `https://www.youtube.com:8443/watch?v=${ID}`,
      `http://www.youtube.com/watch?v=${ID}`,
      `javascript:alert('https://youtu.be/${ID}')`,
      `//youtu.be/${ID}`,
      `youtu.be/${ID}`,
    ]) {
      assert.equal(parseYouTubeUrl(url), null, url)
    }
  })

  it('accepts links ending in a bare ? or # but rejects any userinfo', () => {
    assert.deepEqual(parseYouTubeUrl(`https://youtu.be/${ID}#`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://youtu.be/${ID}?`), { videoId: ID, music: false })
    assert.deepEqual(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}#`), { videoId: ID, music: false })
    assert.equal(isSpotifyUrl(`${SPOTIFY}?`), true)
    for (const url of [
      `https://user@youtube.com/watch?v=${ID}`,
      `https://user:sec@youtube.com/watch?v=${ID}`,
      `https://:sec@youtube.com/watch?v=${ID}`,
      `https://user@youtu.be/${ID}#`,
      // Empty userinfo markers and extra slashes: `new URL()` normalizes them away, so reject raw.
      `https://@youtu.be/${ID}`,
      `https://:@youtu.be/${ID}`,
      `https:///@youtu.be/${ID}`,
      `https:///youtu.be/${ID}`,
      `https://\\@youtu.be/${ID}`,
      `https://\t/@youtu.be/${ID}`,
      `https://\r\n/@youtu.be/${ID}`,
      `https://youtu.be/dQw4\tw9WgXcQ`,
      `https://@www.youtube.com/watch?v=${ID}`,
    ]) {
      assert.equal(parseYouTubeUrl(url), null, url)
    }
    assert.equal(isSpotifyUrl(`https://user@open.spotify.com/track/${SPOTIFY_ID}`), false)
    assert.equal(isSpotifyUrl(`https://@open.spotify.com/track/${SPOTIFY_ID}`), false)
    assert.equal(isAppleMusicUrl('https://:@music.apple.com/us/song/song/1559523359'), false)
  })

  it('requires an exact 11 character video id on a supported path', () => {
    for (const url of [
      'https://youtu.be/dQw4w9WgXc',
      'https://youtu.be/dQw4w9WgXcQQ',
      'https://youtu.be/dQw4w9WgX!Q',
      `https://youtu.be/${ID}/extra`,
      'https://www.youtube.com/watch?v=dQw4w9WgXc',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ%00',
      'https://www.youtube.com/watch',
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/watch/${ID}`,
      `https://music.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/shorts/${ID}/more`,
      `https://www.youtube.com/playlist?list=${ID}`,
      '',
      'not a url',
    ]) {
      assert.equal(parseYouTubeUrl(url), null, url)
    }
  })
})

const SPOTIFY_ID = '4cOdK2wGLETKBW3PvgPWqT'
const SPOTIFY = `https://open.spotify.com/track/${SPOTIFY_ID}`
const APPLE_ALBUM_TRACK = 'https://music.apple.com/us/album/never-gonna-give-you-up/1559523357?i=1559523359'
const APPLE_SONG = 'https://music.apple.com/gb/song/never-gonna-give-you-up/1559523359'

describe('Spotify and Apple Music links', () => {
  it('accepts Spotify track links (with optional intl prefix and trailing slash)', () => {
    for (const url of [
      SPOTIFY,
      `${SPOTIFY}/`,
      `${SPOTIFY}?si=abc123`,
      `https://open.spotify.com/intl-de/track/${SPOTIFY_ID}`,
      `https://open.spotify.com/intl-pt-BR/track/${SPOTIFY_ID}`,
      `https://OPEN.SPOTIFY.COM/track/${SPOTIFY_ID}`,
    ]) {
      assert.equal(isSpotifyUrl(url), true, url)
    }
  })

  it('rejects other Spotify paths, malformed ids and other hosts', () => {
    for (const url of [
      `http://open.spotify.com/track/${SPOTIFY_ID}`,
      `https://open.spotify.com.evil.com/track/${SPOTIFY_ID}`,
      `https://spotify.com/track/${SPOTIFY_ID}`,
      `https://evil.com/open.spotify.com/track/${SPOTIFY_ID}`,
      `https://a:b@open.spotify.com/track/${SPOTIFY_ID}`,
      `https://open.spotify.com:444/track/${SPOTIFY_ID}`,
      'https://open.spotify.com/',
      'https://open.spotify.com/track/abc',
      `https://open.spotify.com/track/${SPOTIFY_ID}x`,
      'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWq!',
      `https://open.spotify.com/track/${SPOTIFY_ID}/extra`,
      `https://open.spotify.com/artist/${SPOTIFY_ID}`,
      `https://open.spotify.com/album/${SPOTIFY_ID}`,
      `https://open.spotify.com/playlist/${SPOTIFY_ID}`,
      'https://open.spotify.com/user/someone',
      'https://open.spotify.com/search/never%20gonna',
      `https://open.spotify.com/intl-/track/${SPOTIFY_ID}`,
      `https://open.spotify.com/foo/track/${SPOTIFY_ID}`,
      `spotify:track:${SPOTIFY_ID}`,
    ]) {
      assert.equal(isSpotifyUrl(url), false, url)
    }
  })

  it('accepts Apple Music song links and album links with ?i=', () => {
    for (const url of [
      APPLE_ALBUM_TRACK,
      APPLE_SONG,
      `${APPLE_SONG}/`,
      'https://music.apple.com/us/album/_/1559523357?i=1559523359',
      'https://music.apple.com/us/album/x/1?i=2&uo=4',
    ]) {
      assert.equal(isAppleMusicUrl(url), true, url)
    }
  })

  it('rejects other Apple Music paths, album-only links and other hosts', () => {
    for (const url of [
      'http://music.apple.com/us/song/x/1',
      'https://geo.music.apple.com/us/song/x/1',
      'https://itunes.apple.com/us/album/x/1?i=2',
      'https://music.apple.com.evil.com/us/song/x/1',
      'https://evilmusic.apple.com/us/song/x/1',
      'https://music.apple.com/',
      'https://music.apple.com/us/album/never-gonna-give-you-up/1559523357',
      'https://music.apple.com/us/album/x/1?i=',
      'https://music.apple.com/us/album/x/1?i=abc',
      'https://music.apple.com/us/album/x/abc?i=2',
      'https://music.apple.com/us/song/x/abc',
      'https://music.apple.com/us/song/1559523359',
      'https://music.apple.com/usa/song/x/1',
      'https://music.apple.com/us/artist/rick-astley/669771',
      'https://music.apple.com/us/playlist/x/pl.123',
      'https://music.apple.com/us/song/x/1/extra',
      'https://music.apple.com/search?term=rick',
    ]) {
      assert.equal(isAppleMusicUrl(url), false, url)
    }
  })

  it('lookup accepts any of the three services', () => {
    assert.equal(isSoundtrackLookupUrl(`https://youtu.be/${ID}`), true)
    assert.equal(isSoundtrackLookupUrl(SPOTIFY), true)
    assert.equal(isSoundtrackLookupUrl(APPLE_SONG), true)
    assert.equal(isSoundtrackLookupUrl('https://open.spotify.com/artist/abc'), false)
    assert.equal(isSoundtrackLookupUrl('https://music.apple.com/us/album/x/1'), false)
    assert.equal(isSoundtrackLookupUrl('https://soundcloud.com/x/y'), false)
    assert.equal(soundtrackLookupSchema.safeParse({ url: 'https://evil.com/?youtu.be' }).success, false)
    assert.equal(soundtrackLookupSchema.safeParse({ url: ` https://youtu.be/${ID} ` }).success, true)
  })
})

describe('soundtrack form validation', () => {
  const full = {
    ...EMPTY_SOUNDTRACK,
    youtubeUrl: `https://music.youtube.com/watch?v=${ID}&si=tracking`,
    title: ' Never Gonna Give You Up ',
    artist: 'Rick Astley',
  }

  it('an empty soundtrack is valid (no soundtrack)', () => {
    assert.deepEqual(soundtrackErrors(EMPTY_SOUNDTRACK), {})
    assert.deepEqual(soundtrackErrors({ ...EMPTY_SOUNDTRACK, title: '   ' }), {})
    assert.equal(toSoundtrack(EMPTY_SOUNDTRACK), null)
  })

  it('a partly filled soundtrack names each missing field', () => {
    assert.deepEqual(Object.keys(soundtrackErrors({ ...EMPTY_SOUNDTRACK, title: 'Song' })).sort(), ['artist', 'youtubeUrl'])
    assert.deepEqual(Object.keys(soundtrackErrors({ ...EMPTY_SOUNDTRACK, youtubeUrl: full.youtubeUrl })).sort(), ['artist', 'title'])
    assert.deepEqual(Object.keys(soundtrackErrors({ ...EMPTY_SOUNDTRACK, note: 'Because.' })).sort(), ['artist', 'title', 'youtubeUrl'])
    assert.deepEqual(
      Object.keys(soundtrackErrors({ ...EMPTY_SOUNDTRACK, spotifyUrl: 'https://evil.com/x' })).sort(),
      ['artist', 'spotifyUrl', 'title', 'youtubeUrl'],
    )
  })

  it('checks links and lengths', () => {
    assert.deepEqual(soundtrackErrors(full), {})
    assert.ok(soundtrackErrors({ ...full, youtubeUrl: `https://youtube.com.evil.com/watch?v=${ID}` }).youtubeUrl)
    assert.ok(soundtrackErrors({ ...full, appleMusicUrl: 'https://geo.music.apple.com/x' }).appleMusicUrl)
    assert.ok(soundtrackErrors({ ...full, spotifyUrl: 'https://open.spotify.com/artist/x' }).spotifyUrl)
    assert.ok(soundtrackErrors({ ...full, appleMusicUrl: 'https://music.apple.com/us/album/x/1' }).appleMusicUrl)
    assert.deepEqual(soundtrackErrors({ ...full, spotifyUrl: SPOTIFY, appleMusicUrl: APPLE_SONG }), {})
    assert.ok(soundtrackErrors({ ...full, title: 'x'.repeat(101) }).title)
    assert.ok(soundtrackErrors({ ...full, artist: 'x'.repeat(101) }).artist)
    assert.ok(soundtrackErrors({ ...full, note: 'x'.repeat(181) }).note)
    assert.deepEqual(soundtrackErrors({ ...full, title: 'x'.repeat(100), note: 'x'.repeat(180) }), {})
  })

  it('zod schema reports issues on the exact field path', () => {
    const result = soundtrackSchema.safeParse({ ...EMPTY_SOUNDTRACK, title: 'Song' })
    assert.equal(result.success, false)
    const paths = result.error.issues.map((i) => i.path.join('.')).sort()
    assert.deepEqual(paths, ['artist', 'youtubeUrl'])

    const post = postSchema.safeParse({
      title: 'Post',
      slug: 'post',
      excerpt: 'Excerpt',
      cover: null,
      useCoverAsOg: false,
      body: '',
      tags: [],
      published: false,
      publishedOn: '',
      soundtrack: { ...EMPTY_SOUNDTRACK, artist: 'Someone' },
    })
    assert.equal(post.success, false)
    assert.deepEqual(post.error.issues.map((i) => i.path.join('.')).sort(), ['soundtrack.title', 'soundtrack.youtubeUrl'])
  })

  it('stores trimmed values and a clean YouTube link', () => {
    assert.deepEqual(toSoundtrack(full), {
      title: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
      youtubeUrl: `https://music.youtube.com/watch?v=${ID}`,
      spotifyUrl: '',
      appleMusicUrl: '',
      note: '',
    })
    assert.equal(toSoundtrack({ ...full, artist: '' }), null)
    assert.equal(toSoundtrack({ ...full, youtubeUrl: `https://youtu.be/${ID}` })?.youtubeUrl, `https://www.youtube.com/watch?v=${ID}`)
  })
})

describe('readSoundtrack (stored data)', () => {
  const stored = {
    title: 'Song',
    artist: 'Artist',
    youtubeUrl: `https://www.youtube.com/watch?v=${ID}`,
    spotifyUrl: SPOTIFY,
    appleMusicUrl: '',
    note: 'Why',
  }

  it('round-trips a valid row', () => {
    assert.deepEqual(readSoundtrack(stored), stored)
    assert.deepEqual(soundtrackFields(readSoundtrack(stored)), stored)
    assert.deepEqual(soundtrackFields(null), EMPTY_SOUNDTRACK)
  })

  it('treats missing optional keys as empty', () => {
    const { spotifyUrl: _s, appleMusicUrl: _a, note: _n, ...required } = stored
    assert.deepEqual(readSoundtrack(required), { ...stored, spotifyUrl: '', note: '' })
  })

  it('drops malformed or tampered rows', () => {
    assert.equal(readSoundtrack(null), null)
    assert.equal(readSoundtrack(undefined), null)
    assert.equal(readSoundtrack('song'), null)
    assert.equal(readSoundtrack([stored]), null)
    assert.equal(readSoundtrack({}), null)
    assert.equal(readSoundtrack({ ...stored, title: 42 }), null)
    assert.equal(readSoundtrack({ ...stored, youtubeUrl: 'https://evil.com/watch?v=dQw4w9WgXcQ' }), null)
    assert.equal(readSoundtrack({ ...stored, spotifyUrl: 'javascript:alert(1)' }), null)
  })
})

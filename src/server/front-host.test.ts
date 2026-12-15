import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createFrontsLoader, frontOrigin, matchFront, parseRequestHost } from '@/server/front-host'
import type { FrontRecord } from '@/server/front-host'

const front = (slug: string, host: string | null, enabled = true): FrontRecord => ({
  slug,
  name: slug.toUpperCase(),
  host,
  enabled,
  indexable: false,
  settings: {},
})

const FRONTS = [front('main', 'esho.dev'), front('swe', 'swe.esho.dev'), front('ba', 'ba.esho.dev', false)]

const resolve = (host: string | null, dev = false) =>
  matchFront(parseRequestHost(host), FRONTS, { dev })?.slug ?? null

describe('parseRequestHost', () => {
  it('lower-cases and strips the port and a leading www.', () => {
    assert.deepEqual(parseRequestHost('WWW.Swe.Esho.DEV:443'), { host: 'swe.esho.dev', port: '443' })
    assert.deepEqual(parseRequestHost('esho.dev'), { host: 'esho.dev', port: null })
    assert.deepEqual(parseRequestHost('esho.dev.'), { host: 'esho.dev', port: null })
  })

  it('reads only the host it is given, first value if there are several', () => {
    assert.equal(parseRequestHost(' SWE.esho.dev:8080 ,other').host, 'swe.esho.dev')
    assert.equal(parseRequestHost('').host, '')
    assert.equal(parseRequestHost(undefined).host, '')
  })

  it('copes with a missing host and IPv6 literals', () => {
    assert.deepEqual(parseRequestHost(null), { host: '', port: null })
    assert.deepEqual(parseRequestHost('[::1]:3000'), { host: '[::1]', port: '3000' })
  })
})

describe('matchFront', () => {
  it('matches an enabled front by exact host, whatever the case, port or www.', () => {
    assert.equal(resolve('swe.esho.dev'), 'swe')
    assert.equal(resolve('SWE.ESHO.DEV:443'), 'swe')
    assert.equal(resolve('www.swe.esho.dev'), 'swe')
  })

  it('gives Main (null) for an unknown host or a disabled front', () => {
    assert.equal(resolve('unknown.example.com'), null)
    assert.equal(resolve('esho.dev.evil.com'), null)
    assert.equal(resolve('ba.esho.dev'), null)
    assert.equal(resolve(''), null)
  })

  it('matches <slug>.localhost in dev only, and never a disabled front', () => {
    assert.equal(resolve('swe.localhost:3000', true), 'swe')
    assert.equal(resolve('swe.localhost:3000', false), null)
    assert.equal(resolve('ba.localhost:3000', true), null)
    assert.equal(resolve('nope.localhost', true), null)
    assert.equal(resolve('localhost:3000', true), null)
  })
})

describe('frontOrigin', () => {
  it('uses https and the stored host for a live front', () => {
    assert.equal(frontOrigin(FRONTS[1], parseRequestHost('WWW.swe.esho.dev:443')), 'https://swe.esho.dev')
  })

  it('keeps http and the port for a local dev front', () => {
    assert.equal(frontOrigin(FRONTS[1], parseRequestHost('swe.localhost:3000')), 'http://swe.localhost:3000')
  })
})

describe('createFrontsLoader', () => {
  /** A loader over a scripted read: each call takes the next outcome. */
  function setup(outcomes: Array<Array<FrontRecord> | Error>) {
    let time = 0
    let reads = 0
    const errors: Array<unknown> = []
    const load = createFrontsLoader(
      () => {
        const outcome = outcomes[Math.min(reads++, outcomes.length - 1)]
        return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome)
      },
      { ttlMs: 60_000, retryMs: 5_000, maxStaleMs: 600_000, now: () => time, onError: (err) => errors.push(err) },
    )
    return { load, errors, reads: () => reads, wait: (ms: number) => (time += ms) }
  }
  const down = new Error('database unreachable')

  it('reuses a good list until it is a minute old', async () => {
    const t = setup([FRONTS])
    assert.equal(await t.load(), FRONTS)
    t.wait(59_000)
    await t.load()
    assert.equal(t.reads(), 1)
    t.wait(2_000)
    await t.load()
    assert.equal(t.reads(), 2)
  })

  it('rejects, and remembers nothing, when the first read fails', async () => {
    const t = setup([down, FRONTS])
    await assert.rejects(t.load(), /unreachable/)
    // The very next request reads again and gets the real list: the failure was not cached as "no fronts".
    assert.equal(await t.load(), FRONTS)
    assert.equal(t.errors.length, 1)
  })

  it('keeps the last good list through a failure and retries soon', async () => {
    const t = setup([FRONTS, down, down, [FRONTS[0]]])
    await t.load()
    t.wait(61_000)
    assert.equal(await t.load(), FRONTS) // read 2 fails, the old list is served
    t.wait(4_000)
    await t.load()
    assert.equal(t.reads(), 2) // inside the retry window: no new read
    t.wait(2_000)
    assert.equal(await t.load(), FRONTS) // read 3 fails too
    t.wait(6_000)
    assert.deepEqual(await t.load(), [FRONTS[0]]) // read 4 works: the new list replaces the old one
    assert.equal(t.reads(), 4)
  })

  it('stops serving an old list once reads have failed for too long', async () => {
    const t = setup([FRONTS, down, down, down, FRONTS])
    await t.load()
    t.wait(61_000)
    assert.equal(await t.load(), FRONTS) // read 2 fails: the list is a minute old, still served
    t.wait(9 * 60_000)
    await assert.rejects(t.load(), /unreachable/) // read 3 fails: the list is over ten minutes old
    await assert.rejects(t.load(), /unreachable/) // read 4: nothing is remembered, so it reads again
    assert.equal(await t.load(), FRONTS) // read 5 works: back to normal
    assert.equal(t.reads(), 5)
  })

  it('shares one read between requests that arrive together', async () => {
    const t = setup([FRONTS])
    await Promise.all([t.load(), t.load(), t.load()])
    assert.equal(t.reads(), 1)
  })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { frontOrigin, matchFront, parseRequestHost } from '@/server/front-host'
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

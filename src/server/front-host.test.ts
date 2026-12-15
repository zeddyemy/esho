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

const resolve = (forwarded: string | null, host: string | null, dev = false) =>
  matchFront(parseRequestHost(forwarded, host), FRONTS, { dev })?.slug ?? null

describe('parseRequestHost', () => {
  it('lower-cases and strips the port and a leading www.', () => {
    assert.deepEqual(parseRequestHost(null, 'WWW.Swe.Esho.DEV:443'), { host: 'swe.esho.dev', port: '443' })
    assert.deepEqual(parseRequestHost(null, 'esho.dev'), { host: 'esho.dev', port: null })
    assert.deepEqual(parseRequestHost(null, 'esho.dev.'), { host: 'esho.dev', port: null })
  })

  it('prefers the first x-forwarded-host value over host', () => {
    assert.equal(parseRequestHost('swe.esho.dev, proxy.internal', 'internal:3000').host, 'swe.esho.dev')
    assert.equal(parseRequestHost(' SWE.esho.dev:8080 ,other', null).host, 'swe.esho.dev')
    assert.equal(parseRequestHost('', 'esho.dev').host, 'esho.dev')
  })

  it('copes with a missing host and IPv6 literals', () => {
    assert.deepEqual(parseRequestHost(null, null), { host: '', port: null })
    assert.deepEqual(parseRequestHost(null, '[::1]:3000'), { host: '[::1]', port: '3000' })
  })
})

describe('matchFront', () => {
  it('matches an enabled front by exact host, whatever the case, port or www.', () => {
    assert.equal(resolve(null, 'swe.esho.dev'), 'swe')
    assert.equal(resolve(null, 'SWE.ESHO.DEV:443'), 'swe')
    assert.equal(resolve(null, 'www.swe.esho.dev'), 'swe')
    assert.equal(resolve('swe.esho.dev,esho.dev', 'esho.dev'), 'swe')
  })

  it('gives Main (null) for an unknown host or a disabled front', () => {
    assert.equal(resolve(null, 'unknown.example.com'), null)
    assert.equal(resolve(null, 'esho.dev.evil.com'), null)
    assert.equal(resolve(null, 'ba.esho.dev'), null)
    assert.equal(resolve(null, ''), null)
  })

  it('matches <slug>.localhost in dev only, and never a disabled front', () => {
    assert.equal(resolve(null, 'swe.localhost:3000', true), 'swe')
    assert.equal(resolve(null, 'swe.localhost:3000', false), null)
    assert.equal(resolve(null, 'ba.localhost:3000', true), null)
    assert.equal(resolve(null, 'nope.localhost', true), null)
    assert.equal(resolve(null, 'localhost:3000', true), null)
  })
})

describe('frontOrigin', () => {
  it('uses https and the stored host for a live front', () => {
    assert.equal(frontOrigin(FRONTS[1], parseRequestHost(null, 'WWW.swe.esho.dev:443')), 'https://swe.esho.dev')
  })

  it('keeps http and the port for a local dev front', () => {
    assert.equal(frontOrigin(FRONTS[1], parseRequestHost(null, 'swe.localhost:3000')), 'http://swe.localhost:3000')
  })
})

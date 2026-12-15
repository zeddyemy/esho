import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  ROBOTS_INDEX,
  ROBOTS_NOINDEX,
  canonicalUrl,
  frontOrigin,
  isArticlePath,
  mainOnlyRedirect,
  robotsMeta,
  robotsTxt,
  sitemapScope,
} from '@/lib/seo-front'
import type { FrontInfo } from '@/lib/fronts'

const MAIN_ORIGIN = 'https://esho.dev'
const main: FrontInfo = { slug: 'main', name: 'Main', origin: MAIN_ORIGIN, isMain: true, indexable: true }
const hidden: FrontInfo = { slug: 'swe', name: 'SWE', origin: 'https://swe.esho.dev', isMain: false, indexable: false }
const listed: FrontInfo = { ...hidden, indexable: true }

describe('canonical address', () => {
  it('points an article on a front at Main', () => {
    assert.equal(canonicalUrl('/writing/hello', hidden, MAIN_ORIGIN), 'https://esho.dev/writing/hello')
    assert.equal(canonicalUrl('/writing/hello', listed, MAIN_ORIGIN), 'https://esho.dev/writing/hello')
  })

  it('points a page on a front at the front', () => {
    assert.equal(canonicalUrl('/', hidden, MAIN_ORIGIN), 'https://swe.esho.dev/')
    assert.equal(canonicalUrl('/work/acme', hidden, MAIN_ORIGIN), 'https://swe.esho.dev/work/acme')
    assert.equal(canonicalUrl('/writing', hidden, MAIN_ORIGIN), 'https://swe.esho.dev/writing')
  })

  it('leaves Main and a missing front on Main', () => {
    for (const front of [main, undefined]) {
      assert.equal(canonicalUrl('/about', front, MAIN_ORIGIN), 'https://esho.dev/about')
      assert.equal(canonicalUrl('/writing/hello', front, MAIN_ORIGIN), 'https://esho.dev/writing/hello')
    }
  })

  it("uses Main's origin for Main even if the front names another", () => {
    assert.equal(frontOrigin({ ...main, origin: 'https://preview.example' }, MAIN_ORIGIN), MAIN_ORIGIN)
  })

  it('tells articles from the writing index', () => {
    assert.equal(isArticlePath('/writing/hello'), true)
    assert.equal(isArticlePath('/writing'), false)
    assert.equal(isArticlePath('/work/hello'), false)
  })
})

describe('robots', () => {
  it('gives a hidden front noindex, follow', () => {
    assert.equal(robotsMeta(hidden, false), ROBOTS_NOINDEX)
    assert.equal(ROBOTS_NOINDEX, 'noindex, follow')
  })

  it('leaves Main and an indexable front indexable unless asked', () => {
    assert.equal(robotsMeta(main, false), ROBOTS_INDEX)
    assert.equal(robotsMeta(listed, false), ROBOTS_INDEX)
    assert.equal(robotsMeta(undefined, false), ROBOTS_INDEX)
    assert.equal(robotsMeta(main, true), ROBOTS_NOINDEX)
  })

  it("keeps Main's robots.txt exactly as before", () => {
    assert.equal(
      robotsTxt(main, MAIN_ORIGIN),
      'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /_serverFn\n\nSitemap: https://esho.dev/sitemap.xml\n',
    )
  })

  it('lets crawlers see a hidden front and lists no sitemap', () => {
    assert.equal(robotsTxt(hidden, MAIN_ORIGIN), 'User-agent: *\nAllow: /\n')
  })

  it("points an indexable front at its own sitemap", () => {
    assert.match(robotsTxt(listed, MAIN_ORIGIN), /Sitemap: https:\/\/swe\.esho\.dev\/sitemap\.xml/)
  })
})

describe('sitemap and feeds', () => {
  it('lists everything on Main, pages on an indexable front, nothing on a hidden one', () => {
    assert.equal(sitemapScope(main), 'all')
    assert.equal(sitemapScope(undefined), 'all')
    assert.equal(sitemapScope(listed), 'pages')
    assert.equal(sitemapScope(hidden), 'none')
  })

  it("redirects feeds on a front to Main's", () => {
    assert.equal(mainOnlyRedirect(main, MAIN_ORIGIN, '/rss.xml'), null)
    assert.equal(mainOnlyRedirect(hidden, MAIN_ORIGIN, '/rss.xml'), 'https://esho.dev/rss.xml')
    assert.equal(mainOnlyRedirect(listed, MAIN_ORIGIN, '/llms.txt'), 'https://esho.dev/llms.txt')
  })
})

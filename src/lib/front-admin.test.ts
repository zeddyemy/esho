import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { DEFAULT_APPEARANCE } from '@/lib/appearance'
import {
  appearanceDiff,
  applyAppearance,
  applyPresentation,
  applySeo,
  isValidFrontHost,
  normalizeFrontHost,
  presentationFromOverrides,
  seoFromOverrides,
  stableJson,
  suggestFrontSlug,
} from '@/lib/front-admin'
import { normalizeFrontOverrides } from '@/lib/front-merge'
import { createFrontSchema, frontHostSchema, updateFrontSchema } from '@/lib/schemas/fronts'
import type { FrontOverrides } from '@/lib/front-merge'
import type { FileAsset, ImageAsset } from '@/types'

const portrait: ImageAsset = { src: 'https://res.cloudinary.com/x/image/upload/esho/site/p.jpg', width: 800, height: 1000, alt: '', publicId: 'esho/site/p' }
const resume: FileAsset = {
  url: 'https://example.supabase.co/storage/v1/object/public/files/resume/1-swe.pdf',
  filename: 'swe.pdf',
  bytes: 1000,
  publicId: 'resume/1-swe.pdf',
  uploadedAt: '2026-12-15T00:00:00Z',
}

describe('suggestFrontSlug', () => {
  it('turns a name into a short name the database accepts', () => {
    assert.equal(suggestFrontSlug('Software engineer'), 'software-engineer')
    assert.equal(suggestFrontSlug('  Résumé & Data!  '), 'resume-data')
    assert.equal(suggestFrontSlug('2nd Front'), 'nd-front')
    assert.equal(suggestFrontSlug('A very long front name that goes on and on'), 'a-very-long-front-name-that-goe')
  })
})

describe('normalizeFrontHost', () => {
  it('keeps only the host, in the form the database stores', () => {
    assert.equal(normalizeFrontHost('https://swe.esho.dev/'), 'swe.esho.dev')
    assert.equal(normalizeFrontHost('  HTTPS://WWW.SWE.esho.dev:443/about?x=1#top '), 'swe.esho.dev')
    assert.equal(normalizeFrontHost('swe.esho.dev.'), 'swe.esho.dev')
    assert.equal(normalizeFrontHost('http://user@swe.esho.dev'), 'swe.esho.dev')
    assert.equal(normalizeFrontHost(''), '')
  })

  it('accepts only addresses the database check accepts', () => {
    assert.ok(isValidFrontHost('swe.esho.dev'))
    assert.ok(isValidFrontHost('front-end.esho.dev'))
    for (const bad of ['-swe.esho.dev', 'swe_.esho.dev', 'swe..esho.dev', 'www.esho.dev', 'swe esho.dev', 'SWE.esho.dev']) {
      assert.equal(isValidFrontHost(bad), false, bad)
    }
  })
})

describe('front schemas', () => {
  it('normalises a pasted address and allows none', () => {
    assert.equal(frontHostSchema.parse('https://swe.esho.dev/'), 'swe.esho.dev')
    assert.equal(frontHostSchema.parse('   '), '')
    assert.equal(frontHostSchema.safeParse('not a host!').success, false)
  })

  it('checks the short name like the database and keeps "main" for Main', () => {
    const ok = createFrontSchema.safeParse({ name: 'SWE', slug: 'swe', seoTitle: '' })
    assert.ok(ok.success)
    for (const slug of ['main', 's', '1swe', 'Swe', 'swe_1', 'a'.repeat(32)]) {
      assert.equal(createFrontSchema.safeParse({ name: 'X', slug, seoTitle: '' }).success, false, slug)
    }
  })

  it('accepts an update with a full link as the address', () => {
    const parsed = updateFrontSchema.parse({ slug: 'swe', name: 'SWE', host: 'https://swe.esho.dev', enabled: true, indexable: false })
    assert.equal(parsed.host, 'swe.esho.dev')
  })
})

describe('applyPresentation', () => {
  const empty = presentationFromOverrides({})

  it('stores nothing when every field follows Main', () => {
    assert.deepEqual(applyPresentation({}, empty), {})
  })

  it('stores only what the form sets, and only "hide" for the switches', () => {
    const next = applyPresentation(
      {},
      { ...empty, roleTitle: '  Software engineer ', openToWork: 'no', hideTestimonials: true, customPortrait: true, portrait },
    )
    assert.deepEqual(next, { roleTitle: 'Software engineer', openToWork: false, showTestimonials: false, portrait })
  })

  it('removes a key when its field is cleared, and keeps SEO and appearance', () => {
    const current: FrontOverrides = { roleTitle: 'Old', tagline: 'Old', resume, seo: { title: 'T' }, appearance: { accent: 'emerald' } }
    const next = applyPresentation(current, { ...presentationFromOverrides(current), roleTitle: '', customResume: false })
    assert.deepEqual(next, { tagline: 'Old', seo: { title: 'T' }, appearance: { accent: 'emerald' } })
  })

  it('stores null for "no portrait on this front"', () => {
    assert.deepEqual(applyPresentation({}, { ...empty, customPortrait: true, portrait: null }), { portrait: null })
  })

  it('round-trips through the form', () => {
    const stored: FrontOverrides = { roleTitle: 'R', availability: 'A', openToWork: true, portrait: null, resume, showWriting: false, showResume: false }
    assert.deepEqual(applyPresentation(stored, presentationFromOverrides(stored)), stored)
  })

  it('never stores identity keys, even if they were in the stored JSON', () => {
    const stored = normalizeFrontOverrides({ ownerName: 'Someone else', email: 'x@y.z', roleTitle: 'R' })
    const next = applyPresentation(stored, presentationFromOverrides(stored))
    assert.deepEqual(next, { roleTitle: 'R' })
    assert.equal(stableJson(normalizeFrontOverrides(next)), stableJson(next))
  })
})

describe('applySeo', () => {
  it('drops the seo key when nothing is set', () => {
    assert.deepEqual(applySeo({ roleTitle: 'R', seo: { title: 'Old' } }, seoFromOverrides({})), { roleTitle: 'R' })
  })

  it('stores the title, description and image the form sets', () => {
    const next = applySeo({}, { title: ' SWE ', description: '', customImage: true, image: null })
    assert.deepEqual(next, { seo: { title: 'SWE', image: null } })
    assert.deepEqual(seoFromOverrides(next), { title: 'SWE', description: '', customImage: true, image: null })
  })
})

describe('appearance overrides', () => {
  const main = { ...DEFAULT_APPEARANCE, accent: 'cobalt' as const }

  it('keeps only the values that differ from Main', () => {
    assert.deepEqual(appearanceDiff(main, { ...main, accent: 'emerald', motion: 'none' }), { accent: 'emerald', motion: 'none' })
    assert.deepEqual(applyAppearance({ roleTitle: 'R' }, main, { ...main, accent: 'signal' }), { roleTitle: 'R', appearance: { accent: 'signal' } })
  })

  it('removes the appearance key when the front matches Main again', () => {
    assert.deepEqual(applyAppearance({ appearance: { accent: 'signal' } }, main, main), {})
  })
})

describe('stableJson', () => {
  it('ignores key order', () => {
    assert.equal(stableJson({ b: 1, a: { d: 2, c: [1, { f: 1, e: 2 }] } }), stableJson({ a: { c: [1, { e: 2, f: 1 }], d: 2 }, b: 1 }))
  })
})

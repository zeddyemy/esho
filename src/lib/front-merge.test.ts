import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  MAIN_FRONT,
  mergeSection,
  mergeSettings,
  normalizeFrontOverrides,
  pickSections,
  sectionFronts,
} from '@/lib/front-merge'
import { seedSettings } from '@/lib/seed/site'
import type { FileAsset, ImageAsset } from '@/types'

const portrait: ImageAsset = { src: 'https://example.com/p.jpg', width: 800, height: 1000, alt: 'Portrait', publicId: 'esho/p' }
const resume: FileAsset = {
  url: 'https://example.com/r.pdf',
  filename: 'SWE résumé.pdf',
  bytes: 1234,
  publicId: 'resume/swe.pdf',
  uploadedAt: '2026-12-01T00:00:00Z',
}

const main = { ...seedSettings, showWriting: true, showTestimonials: true, showResume: true }

describe('mergeSettings', () => {
  it('returns Main unchanged when the front overrides nothing', () => {
    assert.deepEqual(mergeSettings(main, {}), main)
  })

  it('applies positioning overrides', () => {
    const merged = mergeSettings(main, {
      roleTitle: 'Software engineer',
      tagline: 'Systems that last.',
      availability: 'From March',
      openToWork: false,
      portrait,
      resume,
      seo: { description: 'SWE front' },
      appearance: { accent: 'emerald' },
    })
    assert.equal(merged.roleTitle, 'Software engineer')
    assert.equal(merged.tagline, 'Systems that last.')
    assert.equal(merged.availability, 'From March')
    assert.equal(merged.openToWork, false)
    assert.deepEqual(merged.portrait, portrait)
    assert.deepEqual(merged.resume, resume)
    assert.equal(merged.seo.description, 'SWE front')
    assert.deepEqual(merged.appearance, { ...main.appearance, accent: 'emerald' })
    // Untouched SEO fields stay Main's.
    assert.deepEqual(merged.seo.keywords, main.seo.keywords)
    assert.equal(merged.seo.googleVerification, main.seo.googleVerification)
  })

  it('ignores identity keys even when they are present in the overrides', () => {
    const sneaky = { ownerName: 'Someone else', email: 'x@example.com', brandName: 'Other', socials: { github: 'x' } }
    const merged = mergeSettings(main, sneaky as never)
    assert.equal(merged.ownerName, main.ownerName)
    assert.equal(merged.email, main.email)
    assert.equal(merged.brandName, main.brandName)
    assert.deepEqual(merged.socials, main.socials)
  })

  it('ignores identity keys that reach it through stored JSON', () => {
    const overrides = normalizeFrontOverrides({ ownerName: 'Someone else', phones: ['1'], roleTitle: 'SWE' })
    const merged = mergeSettings(main, overrides)
    assert.equal(merged.ownerName, main.ownerName)
    assert.deepEqual(merged.phones, main.phones)
    assert.equal(merged.roleTitle, 'SWE')
  })

  it('combines the show/hide switches with AND: a front can hide, never show', () => {
    const hidden = mergeSettings(main, { showWriting: false, showTestimonials: false, showResume: false })
    assert.equal(hidden.showWriting, false)
    assert.equal(hidden.showTestimonials, false)
    assert.equal(hidden.showResume, false)

    const mainOff = { ...main, showWriting: false, showTestimonials: false, showResume: false }
    const shown = mergeSettings(mainOff, { showWriting: true, showTestimonials: true, showResume: true })
    assert.equal(shown.showWriting, false)
    assert.equal(shown.showTestimonials, false)
    assert.equal(shown.showResume, false)
  })

  it('lets a front remove the portrait or résumé with null', () => {
    const merged = mergeSettings({ ...main, portrait, resume }, { portrait: null, resume: null })
    assert.equal(merged.portrait, null)
    assert.equal(merged.resume, null)
  })

  it('follows the front role in a fallback SEO title, but keeps an explicit one', () => {
    const fallback = { ...main, seo: { ...main.seo, title: `${main.ownerName} | ${main.roleTitle}` } }
    assert.equal(mergeSettings(fallback, { roleTitle: 'SWE' }).seo.title, `${main.ownerName} | SWE`)

    const explicit = { ...main, seo: { ...main.seo, title: 'My own title' } }
    assert.equal(mergeSettings(explicit, { roleTitle: 'SWE' }).seo.title, 'My own title')
    assert.equal(mergeSettings(explicit, { seo: { title: 'Front title' } }).seo.title, 'Front title')
  })
})

describe('normalizeFrontOverrides', () => {
  it('reads nothing from malformed JSON', () => {
    for (const raw of [null, undefined, 'text', 42, [], [1, 2]]) assert.deepEqual(normalizeFrontOverrides(raw), {})
  })

  it('drops unknown keys and ignores bad values without losing good ones', () => {
    const overrides = normalizeFrontOverrides({
      roleTitle: 'SWE',
      tagline: 42,
      openToWork: 'yes',
      showWriting: false,
      portrait: { src: '' },
      resume: { url: 'https://example.com/r.pdf' },
      seo: { title: 'Front title', description: { bad: true }, extra: 'x' },
      appearance: { accent: 'neon', motion: 'none', headingWeight: 450, extra: 1 },
      email: 'x@example.com',
      whatever: true,
    })
    assert.deepEqual(overrides, {
      roleTitle: 'SWE',
      showWriting: false,
      seo: { title: 'Front title' },
      appearance: { motion: 'none' },
    })
  })

  it('keeps valid images, files and explicit nulls', () => {
    const overrides = normalizeFrontOverrides({ portrait, resume, seo: { image: null } })
    assert.deepEqual(overrides, { portrait, resume, seo: { image: null } })
  })

  it('ignores an image or file that could not be shown, so Main\'s stays in place', () => {
    const bad = normalizeFrontOverrides({
      roleTitle: 'SWE',
      portrait: { ...portrait, src: 'not a web address' },
      resume: { ...resume, publicId: null, url: 'resume.pdf' },
      seo: { image: { ...portrait, src: 'javascript:alert(1)' } },
    })
    assert.deepEqual(bad, { roleTitle: 'SWE' })
    // A stored file needs a path in our storage, or failing that an https address.
    assert.deepEqual(normalizeFrontOverrides({ resume: { ...resume, publicId: '../secrets.pdf' } }), {})
    const byUrl = { ...resume, publicId: null, url: 'https://example.supabase.co/storage/v1/object/public/files/resume/cv.pdf' }
    assert.deepEqual(normalizeFrontOverrides({ resume: byUrl }), { resume: byUrl })
  })

  it('drops nested groups that end up empty', () => {
    assert.deepEqual(normalizeFrontOverrides({ seo: { title: 7 }, appearance: { accent: 'neon' } }), {})
  })
})

describe('page section pick', () => {
  const rows = [
    { front: MAIN_FRONT, section: 'hero', data: { headline: 'Main hero' } },
    { front: 'swe', section: 'hero', data: { headline: 'SWE hero' } },
    { front: MAIN_FRONT, section: 'intro', data: { statement: 'Main intro' } },
  ]

  it('asks for Main only on Main, and for the front plus Main elsewhere', () => {
    assert.deepEqual(sectionFronts(MAIN_FRONT), [MAIN_FRONT])
    assert.deepEqual(sectionFronts('swe'), ['swe', MAIN_FRONT])
  })

  it('prefers the front row, then Main, then the seed default', () => {
    const seed = { headline: 'Seed', subheadline: 'Seed sub' }
    const picked = pickSections(rows, 'swe')
    assert.deepEqual(picked.hero, { headline: 'SWE hero' })
    assert.deepEqual(picked.intro, { statement: 'Main intro' })
    assert.equal(picked.cta, undefined)

    assert.deepEqual(mergeSection(picked.hero, seed), { headline: 'SWE hero', subheadline: 'Seed sub' })
    assert.deepEqual(mergeSection(picked.cta, seed), seed)
  })

  it('does not depend on row order', () => {
    assert.deepEqual(pickSections([...rows].reverse(), 'swe'), pickSections(rows, 'swe'))
  })

  it('never shows another front its rows', () => {
    assert.deepEqual(pickSections(rows, MAIN_FRONT).hero, { headline: 'Main hero' })
    assert.deepEqual(pickSections(rows, 'ba').hero, { headline: 'Main hero' })
  })
})

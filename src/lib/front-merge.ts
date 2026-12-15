/**
 * Pure front logic: the shape of a front's stored overrides and how they merge
 * over Main. Kept free of `@/lib/seo` (which reads `import.meta.env` at load)
 * so plain-Node unit tests can import it. `@/lib/fronts` re-exports all of it.
 */
import { z } from 'zod'

import { ACCENTS, BODY_FONTS, HEADING_FONTS, HEADING_WEIGHTS, HEADING_WIDTHS, MOTION_LEVELS, PORTRAIT_SHAPES } from '@/lib/appearance'
import type { Appearance } from '@/lib/appearance'
import type { SeoSettings } from '@/lib/seo-pages'
import type { FileAsset, ImageAsset, SiteSettings } from '@/types'

export const MAIN_FRONT = 'main'

/**
 * What a front may change about how it presents the owner (positioning only).
 * Every key is optional; a missing key means "same as Main". Identity fields
 * (names, logo, contact details, socials, footer, verification codes) are not
 * here on purpose: they are facts about one person and stay shared.
 */
export interface FrontOverrides {
  roleTitle?: string
  tagline?: string
  availability?: string
  openToWork?: boolean
  /** Null means "no portrait on this front". */
  portrait?: ImageAsset | null
  /** Null means "no résumé on this front". */
  resume?: FileAsset | null
  /** The three switches combine with Main's using AND: a front can hide, never show. */
  showWriting?: boolean
  showTestimonials?: boolean
  showResume?: boolean
  seo?: Partial<Pick<SeoSettings, 'title' | 'description' | 'image'>>
  appearance?: Partial<Appearance>
}

/* ---------- Reading stored JSON ---------- */

// Every field falls back to `undefined` when its stored value is bad, so one
// broken key never discards the rest. z.object drops unknown keys.
const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined)

/** A web address or a site path. Anything else would replace Main's working value with a broken one. */
const isLocation = (value: string) => /^https?:\/\/[^\s/]+\S*$/i.test(value) || /^\/[^\s/]/.test(value)
/** Path of a résumé in this project's file storage (see storedFileUrl in server/storage.ts). */
const isStoredResume = (id: string) => /^resume\/[^/]+\.pdf$/i.test(id) && !id.includes('..')

const imageSchema = z.object({
  src: z.string().trim().refine(isLocation),
  width: z.number(),
  height: z.number(),
  alt: z.string(),
  publicId: z.string().nullable().optional().catch(undefined),
  color: z.string().nullable().optional().catch(undefined),
  credit: z.string().nullable().optional().catch(undefined),
})

const fileSchema = z
  .object({
    url: z.string().trim(),
    filename: z.string(),
    bytes: z.number(),
    publicId: z.string().nullable().optional().catch(undefined),
    uploadedAt: z.string(),
  })
  .refine((file) => (file.publicId ? isStoredResume(file.publicId) : /^https:\/\/[^\s/]+\/\S+$/i.test(file.url)))

const oneOf = <T extends Record<string, unknown>>(options: T) =>
  z.enum(Object.keys(options) as [keyof T & string, ...Array<keyof T & string>])

const appearanceOverridesSchema = z.object({
  headingFont: optional(oneOf(HEADING_FONTS)),
  headingWeight: optional(z.number().refine((w) => (HEADING_WEIGHTS as ReadonlyArray<number>).includes(w))),
  headingWidth: optional(oneOf(HEADING_WIDTHS)),
  headingUppercase: optional(z.boolean()),
  bodyFont: optional(oneOf(BODY_FONTS)),
  accent: optional(oneOf(ACCENTS)),
  portraitShape: optional(z.enum(PORTRAIT_SHAPES)),
  motion: optional(oneOf(MOTION_LEVELS)),
})

// Same limits as normalizeSeo in lib/seo-pages.ts.
const seoOverridesSchema = z.object({
  title: optional(z.string().trim().max(70)),
  description: optional(z.string().trim().max(170)),
  image: optional(imageSchema.nullable()),
})

export const frontOverridesSchema = z.object({
  roleTitle: optional(z.string().trim().max(120)),
  tagline: optional(z.string().trim().max(300)),
  availability: optional(z.string().trim().max(200)),
  openToWork: optional(z.boolean()),
  portrait: optional(imageSchema.nullable()),
  resume: optional(fileSchema.nullable()),
  showWriting: optional(z.boolean()),
  showTestimonials: optional(z.boolean()),
  showResume: optional(z.boolean()),
  seo: optional(seoOverridesSchema),
  appearance: optional(appearanceOverridesSchema),
})

/** Drops `undefined` entries so "key missing" is the only way to say "same as Main". */
function compact<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** Reads `fronts.settings`. Never throws: unknown keys are dropped and bad values ignored. */
export function normalizeFrontOverrides(raw: unknown): FrontOverrides {
  const parsed = frontOverridesSchema.catch({}).parse(raw && typeof raw === 'object' ? raw : {})
  const out: FrontOverrides = compact(parsed)
  if (parsed.seo) {
    const seo = compact(parsed.seo)
    if (Object.keys(seo).length) out.seo = seo
    else delete out.seo
  }
  if (parsed.appearance) {
    const appearance = compact(parsed.appearance)
    if (Object.keys(appearance).length) out.appearance = appearance
    else delete out.appearance
  }
  return out
}

/* ---------- Merging over Main ---------- */

type MergeableSettings = Omit<SiteSettings, 'front'>

/**
 * Main's settings with a front's overrides applied. Only positioning keys are
 * read from `overrides`; anything else in it is ignored, even if present.
 */
export function mergeSettings<T extends MergeableSettings>(main: T, overrides: FrontOverrides): T {
  const o = overrides
  const roleTitle = o.roleTitle ?? main.roleTitle

  // When Main has no SEO title, toSettings fills it as "Owner | Role". Follow
  // the front's role in that case, unless the front sets its own title.
  const mainTitleIsFallback = main.seo.title === `${main.ownerName} | ${main.roleTitle}`
  const seoTitle = o.seo?.title || (mainTitleIsFallback ? `${main.ownerName} | ${roleTitle}` : main.seo.title)

  return {
    ...main,
    roleTitle,
    tagline: o.tagline ?? main.tagline,
    availability: o.availability ?? main.availability,
    openToWork: o.openToWork ?? main.openToWork,
    portrait: o.portrait !== undefined ? o.portrait : main.portrait,
    resume: o.resume !== undefined ? o.resume : main.resume,
    showWriting: main.showWriting && (o.showWriting ?? true),
    showTestimonials: main.showTestimonials && (o.showTestimonials ?? true),
    showResume: main.showResume && (o.showResume ?? true),
    appearance: { ...main.appearance, ...o.appearance },
    seo: {
      ...main.seo,
      title: seoTitle,
      description: o.seo?.description || main.seo.description,
      image: o.seo?.image !== undefined ? o.seo.image : main.seo.image,
    },
  }
}

/* ---------- Page sections ---------- */

/** Fronts whose page_content rows a request needs: its own and Main's (just Main for Main). */
export function sectionFronts(slug: string): Array<string> {
  return slug === MAIN_FRONT ? [MAIN_FRONT] : [slug, MAIN_FRONT]
}

export interface SectionRow {
  front: string
  section: string
  data: unknown
}

/** One entry per section: the front's own row if it has one, else Main's. */
export function pickSections(rows: ReadonlyArray<SectionRow>, slug: string): Record<string, unknown> {
  const picked = new Map<string, unknown>()
  for (const row of rows) if (row.front === MAIN_FRONT && !picked.has(row.section)) picked.set(row.section, row.data)
  for (const row of rows) if (row.front === slug) picked.set(row.section, row.data)
  return Object.fromEntries(picked)
}

/** Shallow-merges stored section data over the seed default (new fields stay filled). */
export function mergeSection<T extends object>(stored: unknown, fallback: T): T {
  return stored && typeof stored === 'object' ? { ...fallback, ...(stored as Partial<T>) } : fallback
}

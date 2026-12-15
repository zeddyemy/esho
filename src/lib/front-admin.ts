/**
 * Pure helpers for editing fronts in the admin: address and short-name rules,
 * and turning the admin forms into the overrides stored in `fronts.settings`.
 * No env, database or `@/lib/seo` access, so plain-Node unit tests can import it.
 */
import { MAIN_FRONT } from '@/lib/front-merge'
import type { Appearance } from '@/lib/appearance'
import type { FrontOverrides } from '@/lib/front-merge'
import type { FileAsset, ImageAsset } from '@/types'

/* ---------- Short name (slug) and address (host) ---------- */

/** Same rule as the check on `fronts.slug` in 0004_fronts.sql. */
export const FRONT_SLUG_PATTERN = /^[a-z][a-z0-9-]{1,30}$/

/** Same rule as the check on `fronts.host` in 0004_fronts.sql (plus: no leading "www."). */
export const FRONT_HOST_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/

export const isMainFront = (slug: string) => slug === MAIN_FRONT

/** A short name suggested from the front's name: "Software engineer" gives "software-engineer". */
export function suggestFrontSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, 31)
    .replace(/-+$/g, '')
  return slug
}

/**
 * The form `fronts.host` stores: lower case, no scheme, path, port, trailing
 * dot or leading "www.". "https://www.SWE.esho.dev:443/about" gives "swe.esho.dev".
 * Returns '' for empty input. The result still needs FRONT_HOST_PATTERN.
 */
export function normalizeFrontHost(input: string): string {
  let host = input.trim().toLowerCase()
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '') // scheme
  host = host.replace(/^[^@/]*@/, '') // user info
  host = host.split(/[/?#]/)[0] // path, query, fragment
  host = host.replace(/:\d*$/, '') // port
  host = host.replace(/\.+$/, '') // trailing dot
  host = host.replace(/^www\./, '')
  return host
}

export const isValidFrontHost = (host: string) => FRONT_HOST_PATTERN.test(host) && !host.startsWith('www.')

/* ---------- "How this front presents you" (Settings) ---------- */

export type FollowMain = 'main' | 'yes' | 'no'

/** The Settings form on a front. Empty text and "off" switches mean "follow Main". */
export interface FrontPresentationInput {
  roleTitle: string
  tagline: string
  availability: string
  openToWork: FollowMain
  /** On: this front has its own portrait (an empty one means "no portrait here"). */
  customPortrait: boolean
  portrait: ImageAsset | null
  customResume: boolean
  resume: FileAsset | null
  hideWriting: boolean
  hideTestimonials: boolean
  hideResume: boolean
}

export function presentationFromOverrides(o: FrontOverrides): FrontPresentationInput {
  return {
    roleTitle: o.roleTitle ?? '',
    tagline: o.tagline ?? '',
    availability: o.availability ?? '',
    openToWork: o.openToWork === undefined ? 'main' : o.openToWork ? 'yes' : 'no',
    customPortrait: o.portrait !== undefined,
    portrait: o.portrait ?? null,
    customResume: o.resume !== undefined,
    resume: o.resume ?? null,
    hideWriting: o.showWriting === false,
    hideTestimonials: o.showTestimonials === false,
    hideResume: o.showResume === false,
  }
}

/** The overrides with the presentation keys replaced by the form's values. SEO and appearance are kept. */
export function applyPresentation(o: FrontOverrides, input: FrontPresentationInput): FrontOverrides {
  const {
    roleTitle: _r,
    tagline: _t,
    availability: _a,
    openToWork: _o,
    portrait: _p,
    resume: _cv,
    showWriting: _w,
    showTestimonials: _ts,
    showResume: _sr,
    ...rest
  } = o
  const next: FrontOverrides = { ...rest }
  const text = (value: string) => value.trim() || undefined
  if (text(input.roleTitle)) next.roleTitle = input.roleTitle.trim()
  if (text(input.tagline)) next.tagline = input.tagline.trim()
  if (text(input.availability)) next.availability = input.availability.trim()
  if (input.openToWork !== 'main') next.openToWork = input.openToWork === 'yes'
  if (input.customPortrait) next.portrait = input.portrait
  if (input.customResume) next.resume = input.resume
  // A front can only hide what Main shows, so only `false` is ever stored.
  if (input.hideWriting) next.showWriting = false
  if (input.hideTestimonials) next.showTestimonials = false
  if (input.hideResume) next.showResume = false
  return next
}

/* ---------- SEO ---------- */

export interface FrontSeoInput {
  title: string
  description: string
  /** On: this front has its own share image (an empty one means "the generated card"). */
  customImage: boolean
  image: ImageAsset | null
}

export function seoFromOverrides(o: FrontOverrides): FrontSeoInput {
  return {
    title: o.seo?.title ?? '',
    description: o.seo?.description ?? '',
    customImage: o.seo?.image !== undefined,
    image: o.seo?.image ?? null,
  }
}

export function applySeo(o: FrontOverrides, input: FrontSeoInput): FrontOverrides {
  const { seo: _seo, ...rest } = o
  const seo: NonNullable<FrontOverrides['seo']> = {}
  if (input.title.trim()) seo.title = input.title.trim()
  if (input.description.trim()) seo.description = input.description.trim()
  if (input.customImage) seo.image = input.image
  return Object.keys(seo).length ? { ...rest, seo } : rest
}

/* ---------- Appearance ---------- */

/** Only the appearance values that differ from Main's. */
export function appearanceDiff(main: Appearance, value: Appearance): Partial<Appearance> {
  const diff: Partial<Record<keyof Appearance, unknown>> = {}
  for (const key of Object.keys(value) as Array<keyof Appearance>) {
    if (value[key] !== main[key]) diff[key] = value[key]
  }
  return diff as Partial<Appearance>
}

export function applyAppearance(o: FrontOverrides, main: Appearance, value: Appearance): FrontOverrides {
  const { appearance: _a, ...rest } = o
  const diff = appearanceDiff(main, value)
  return Object.keys(diff).length ? { ...rest, appearance: diff } : rest
}

/* ---------- Checking a write ---------- */

/** JSON with object keys sorted, so two values can be compared regardless of key order. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )
}

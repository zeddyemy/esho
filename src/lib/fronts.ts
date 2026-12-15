/**
 * Fronts: several presentations of the owner served from this one site, each
 * on its own address (see .plans/portfolio-fronts.html in the workspace).
 * "main" is the general site; every other front stores only what differs.
 */
import { MAIN_FRONT } from '@/lib/front-merge'
import { SITE_URL } from '@/lib/seo'

export {
  MAIN_FRONT,
  frontOverridesSchema,
  mergeSection,
  mergeSettings,
  normalizeFrontOverrides,
  pickSections,
  sectionFronts,
} from '@/lib/front-merge'
export type { FrontOverrides, SectionRow } from '@/lib/front-merge'

/** The front a request is being served for. Reaches every page through `settings.front`. */
export interface FrontInfo {
  /** Short key: 'main', 'swe', ... */
  slug: string
  name: string
  /** Scheme and host with no trailing slash, e.g. 'https://swe.esho.dev'. */
  origin: string
  isMain: boolean
  /** False keeps the front out of search engines. */
  indexable: boolean
  /** True only while the signed-in owner previews this front (see server/front-preview.ts). */
  preview?: boolean
}

export const MAIN_FRONT_INFO: FrontInfo = { slug: MAIN_FRONT, name: 'Main', origin: SITE_URL, isMain: true, indexable: true }

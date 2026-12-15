import type { Appearance } from '@/lib/appearance'
import type { FrontInfo } from '@/lib/fronts'
import type { HideableSectionKey } from '@/lib/sections'
import type { SeoSettings } from '@/lib/seo-pages'

/**
 * Domain types. These mirror the Supabase tables in `supabase/migrations`
 * (snake_case columns are mapped to camelCase in `server/mappers.ts`) so seed
 * data and live data share one shape.
 */

/**
 * An image reference. `src` is an absolute URL (Cloudinary secure_url or any
 * external CDN) and is resized at render time by `lib/media.ts`.
 * `publicId` is set for Cloudinary uploads so they can be destroyed later.
 */
export interface ImageAsset {
  src: string
  width: number
  height: number
  alt: string
  publicId?: string | null
  color?: string | null
  /** Photographer credit for stock/seed images. */
  credit?: string | null
}

/** A non-image upload (the résumé PDF). */
export interface FileAsset {
  url: string
  filename: string
  bytes: number
  publicId?: string | null
  uploadedAt: string
}

export const SOCIAL_KEYS = ['github', 'linkedin', 'x', 'instagram', 'youtube', 'dribbble', 'medium'] as const

export type SocialKey = (typeof SOCIAL_KEYS)[number]

export type SocialLinks = Partial<Record<SocialKey, string>>

export interface SiteSettings {
  /** Which front this request is served for (address, name, search visibility). */
  front: FrontInfo
  /** Wordmark shown in the header and footer ("Esho"). */
  brandName: string
  ownerName: string
  roleTitle: string
  tagline: string
  logo: ImageAsset | null
  portrait: ImageAsset | null
  /** Short availability line, e.g. "Taking on new projects from January". */
  availability: string
  openToWork: boolean
  email: string
  phones: Array<string>
  whatsapp: string
  location: string
  socials: SocialLinks
  resume: FileAsset | null
  footerNote: string
  showWriting: boolean
  showTestimonials: boolean
  showResume: boolean
  appearance: Appearance
  /** Sections switched off in the admin (see lib/sections.ts). */
  hiddenSections: Array<HideableSectionKey>
  /**
   * Search and sharing. `title` is never blank here (it falls back to name and
   * role); every other field may be. Verification codes are the content="..." values.
   */
  seo: SeoSettings
}

/* ---------- Projects ---------- */

export interface ProjectLink {
  label: string
  url: string
}

export interface ProjectMetric {
  value: string
  label: string
}

export interface Project {
  id: string
  slug: string
  title: string
  summary: string
  role: string
  client: string
  year: number
  tags: Array<string>
  stack: Array<string>
  links: Array<ProjectLink>
  metrics: Array<ProjectMetric>
  cover: ImageAsset
  gallery: Array<ImageAsset>
  /** Case study in markdown. */
  body: string
  featured: boolean
  /** Set only on a front that chose "Not featured here": the homepage's fallback list leaves it out too. Never set on Main. */
  notFeaturedHere?: boolean
  published: boolean
  sortOrder: number
  updatedAt: string
}

/** List item without the heavy fields. */
export type ProjectSummary = Omit<Project, 'body' | 'gallery'>

/* ---------- Writing ---------- */

/** Optional song for an article (stored as `soundtrack` inside the `posts.cover` JSONB). '' = not set. */
export interface PostSoundtrack {
  title: string
  artist: string
  /** Clean music.youtube.com or youtube.com watch link. */
  youtubeUrl: string
  spotifyUrl: string
  appleMusicUrl: string
  /** "Why this track", optional. */
  note: string
}

export interface Post {
  id: string
  slug: string
  title: string
  excerpt: string
  cover: ImageAsset | null
  /** When true (and `cover` is set), social link previews use the cover photo instead of the generated card. */
  useCoverAsOg: boolean
  /** Markdown. */
  body: string
  tags: Array<string>
  published: boolean
  publishedAt: string | null
  updatedAt: string
  readingMinutes: number
  soundtrack: PostSoundtrack | null
}

export type PostSummary = Omit<Post, 'body' | 'soundtrack'>

/* ---------- About ---------- */

export const EXPERIENCE_KINDS = ['work', 'education'] as const

export type ExperienceKind = (typeof EXPERIENCE_KINDS)[number]

export interface Experience {
  id: string
  kind: ExperienceKind
  organisation: string
  title: string
  location: string
  url: string
  /** ISO date (YYYY-MM-DD); only month and year are shown. */
  startDate: string
  /** Null means "present". */
  endDate: string | null
  summary: string
  highlights: Array<string>
  stack: Array<string>
  visible: boolean
  sortOrder: number
}

export interface StackGroup {
  id: string
  title: string
  description: string
  items: Array<string>
  visible: boolean
  sortOrder: number
}

export interface Testimonial {
  id: string
  quote: string
  name: string
  role: string
  company: string
  avatar: ImageAsset | null
  visible: boolean
  sortOrder: number
}

/* ---------- Inquiries ---------- */

export const INQUIRY_STATUSES = ['new', 'read', 'replied', 'archived'] as const

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number]

export interface Inquiry {
  id: string
  name: string
  email: string
  company: string | null
  projectType: string | null
  budget: string | null
  timeline: string | null
  message: string
  status: InquiryStatus
  createdAt: string
  /** Short name of the front it was sent from; null if not recorded (or that front was deleted). */
  front: string | null
}

/* ---------- Editable page sections (page_content table) ---------- */

export interface HeroContent {
  headline: string
  subheadline: string
  primaryCta: string
  secondaryCta: string
}

export interface IntroContent {
  statement: string
  body: string
}

export interface Capability {
  title: string
  body: string
  points: Array<string>
  image: ImageAsset | null
}

export interface CapabilitiesContent {
  heading: string
  items: Array<Capability>
}

export interface CtaContent {
  heading: string
  body: string
}

export interface HomeContent {
  hero: HeroContent
  intro: IntroContent
  capabilities: CapabilitiesContent
  cta: CtaContent
}

export interface AboutContent {
  heading: string
  lead: string
  /** Markdown paragraphs. */
  story: string
  image: ImageAsset | null
  facts: Array<{ label: string; value: string }>
  principles: Array<{ title: string; body: string }>
  /** Heading of the tools section. */
  stackHeading: string
  /** One line under the tools heading; blank hides it. */
  stackIntro: string
}

export interface ContactContent {
  heading: string
  body: string
  responseNote: string
  projectTypes: Array<string>
  budgets: Array<string>
}

export interface PageHeaderContent {
  heading: string
  body: string
}

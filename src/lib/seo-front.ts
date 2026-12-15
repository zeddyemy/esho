/**
 * Per-front search and sharing rules (see "Search engines and sharing" in
 * .plans/portfolio-fronts.html). Pure: no env access, so plain Node tests can
 * import it. Callers pass Main's origin in.
 */
import type { FrontInfo } from '@/lib/fronts'

export const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
export const ROBOTS_NOINDEX = 'noindex, follow'

/** Origin of the front being served. Main (or no front) always answers Main's origin. */
export function frontOrigin(front: FrontInfo | undefined, mainOrigin: string) {
  return front && !front.isMain ? front.origin : mainOrigin
}

export function joinUrl(origin: string, pathOrUrl: string) {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl
  return `${origin}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
}

/** An article page, `/writing/<slug>`. The writing index is a page, not an article. */
export function isArticlePath(path: string) {
  return /^\/writing\/[^/?#]+/.test(path)
}

/** Canonical address of a path: articles always name Main as the original, pages their own front. */
export function canonicalUrl(path: string, front: FrontInfo | undefined, mainOrigin: string) {
  return joinUrl(isArticlePath(path) ? mainOrigin : frontOrigin(front, mainOrigin), path)
}

export function robotsMeta(front: FrontInfo | undefined, noindex: boolean) {
  return noindex || (front ? !front.indexable : false) ? ROBOTS_NOINDEX : ROBOTS_INDEX
}

/**
 * robots.txt body. A hidden front allows everything and lists no sitemap, so
 * crawlers can fetch its pages and see their noindex.
 */
export function robotsTxt(front: FrontInfo | undefined, mainOrigin: string) {
  if (front && !front.indexable) return ['User-agent: *', 'Allow: /', ''].join('\n')
  return ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /_serverFn', '', `Sitemap: ${frontOrigin(front, mainOrigin)}/sitemap.xml`, ''].join('\n')
}

/** What a front's sitemap lists: Main everything, an indexable front its pages and projects, a hidden front nothing. */
export function sitemapScope(front: FrontInfo | undefined): 'all' | 'pages' | 'none' {
  if (!front || front.isMain) return 'all'
  return front.indexable ? 'pages' : 'none'
}

/** Feeds that exist only on Main (rss.xml, llms.txt): the Main address to redirect to, or null to serve here. */
export function mainOnlyRedirect(front: FrontInfo | undefined, mainOrigin: string, path: string) {
  return front && !front.isMain ? joinUrl(mainOrigin, path) : null
}

/** Main's pages: edits show within about a minute; an old copy may be served while a new one is made. */
export const MAIN_PAGE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400'
/** A front's pages: also kept a minute, but never served stale for long, so switching a front off or editing it shows quickly. */
export const FRONT_PAGE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60'
export const NO_STORE = 'private, no-store'

/**
 * Cache-Control for a public page. No front means the settings failed to load
 * (database or front lookup); a preview is for the owner only. Neither is kept.
 */
export function pageCacheControl(front: FrontInfo | undefined) {
  if (!front || front.preview) return NO_STORE
  return front.isMain ? MAIN_PAGE_CACHE : FRONT_PAGE_CACHE
}

/** Cache-Control for a generated share image: a day on Main, five minutes on a front. */
export function ogCacheControl(front: FrontInfo) {
  return front.isMain ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' : 'public, max-age=300, s-maxage=300'
}

/**
 * Link to the résumé PDF. In the owner's preview it names the front, so the
 * request is not answered from the CDN's copy of Main's PDF.
 */
export function resumeHref(front: FrontInfo | undefined) {
  return front?.preview ? `/resume?preview=${encodeURIComponent(front.slug)}` : '/resume'
}

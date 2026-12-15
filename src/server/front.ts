/**
 * Works out which front a request is for. Server-only.
 *
 * The front comes from the request host only, never from client input, so a
 * cached page is always tied to its address. Main's own address is answered
 * without the database. Any other host needs the list of fronts: an unknown
 * host or a disabled front answers Main, but if the list cannot be read at all
 * `resolveFront()` throws, so a front's address fails (and is not cached)
 * rather than showing Main's indexable pages.
 */
import { getCookie, getRequestHeader, setResponseHeader } from '@tanstack/react-start/server'

import { MAIN_FRONT, MAIN_FRONT_INFO, normalizeFrontOverrides } from '@/lib/fronts'
import { getAdmin } from '@/server/auth'
import { createFrontsLoader, frontOrigin, matchFront, parseRequestHost, requestOrigin } from '@/server/front-host'
import { PREVIEW_COOKIE, pickPreviewFront } from '@/server/front-preview'
import { storedFileUrl } from '@/server/storage'
import { getPublicClient } from '@/server/supabase'
import type { FrontInfo, FrontOverrides } from '@/lib/fronts'
import type { FrontRecord } from '@/server/front-host'

export interface ResolvedFront {
  info: FrontInfo
  /** What this front changes about Main's settings. Always empty for Main. */
  overrides: FrontOverrides
}

export const MAIN_RESOLVED: ResolvedFront = { info: MAIN_FRONT_INFO, overrides: {} }

const FRONT_COLUMNS = 'slug, name, host, enabled, indexable, settings'

const CACHE_MS = 60_000
const RETRY_MS = 5_000
const LOOKUP_TIMEOUT_MS = 3_000
/** A list that could not be refreshed for this long is dropped: the front then fails instead of showing old settings. */
const MAX_STALE_MS = 10 * 60_000

/** The enabled fronts, read at most once a minute per server instance. */
const loadFronts = createFrontsLoader(
  async () => {
    // RLS returns enabled fronts only to the public client; the filter says so explicitly.
    const { data, error } = await getPublicClient()
      .from('fronts')
      .select(FRONT_COLUMNS)
      .eq('enabled', true)
      .abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))
    if (error) throw new Error(error.message)
    return data
  },
  { ttlMs: CACHE_MS, retryMs: RETRY_MS, maxStaleMs: MAX_STALE_MS, onError: (err) => console.error('[front] could not read fronts', err) },
)

/** Main's host as configured for this build, in the form `parseRequestHost` gives. */
const MAIN_HOST = (() => {
  try {
    return parseRequestHost(new URL(MAIN_FRONT_INFO.origin).host).host
  } catch {
    return ''
  }
})()

function requestHost() {
  try {
    return parseRequestHost(getRequestHeader('host'))
  } catch {
    return parseRequestHost(null)
  }
}

/** The front's overrides as served: a résumé that /resume could not serve (not in this project's storage) is dropped. */
function servedOverrides(record: FrontRecord): FrontOverrides {
  const overrides = normalizeFrontOverrides(record.settings)
  if (overrides.resume && !storedFileUrl(overrides.resume)) delete overrides.resume
  return overrides
}

/**
 * The signed-in owner's preview of a front (enabled or not), or null. Only
 * checked when the cookie is present; without a real admin session the cookie
 * is ignored completely. A previewed front is never cached: not in the fronts
 * list above, not at the CDN.
 */
async function resolvePreview(request: ReturnType<typeof requestHost>): Promise<ResolvedFront | null> {
  const record = await pickPreviewFront({
    allowPreview: true,
    cookie: getCookie(PREVIEW_COOKIE),
    getAdmin: () => getAdmin(),
    // The admin's own client: row level security lets the admin read fronts that are switched off.
    readFront: async (admin, slug) => {
      const { data, error } = await admin.db.from('fronts').select(FRONT_COLUMNS).eq('slug', slug).maybeSingle()
      if (error) throw new Error(error.message)
      return data
    },
  })
  if (!record) return null
  setResponseHeader('Cache-Control', 'private, no-store')
  return {
    info: {
      slug: record.slug,
      name: record.name,
      // Links stay on the address being viewed (normally Main's).
      origin: requestOrigin(request),
      isMain: false,
      indexable: false,
      preview: true,
    },
    overrides: servedOverrides(record),
  }
}

export interface ResolveFrontOptions {
  /**
   * Honour the owner's preview cookie. Only the page server functions and the
   * résumé (which then answers "private, no-store") pass this: the other raw
   * routes (robots, sitemap, feeds, share images) send public cache headers
   * and must never answer with a previewed front.
   */
  allowPreview?: boolean
}

export async function resolveFront({ allowPreview = false }: ResolveFrontOptions = {}): Promise<ResolvedFront> {
  const request = requestHost()
  if (allowPreview) {
    const previewed = await resolvePreview(request)
    if (previewed) return previewed
  }
  if (!request.host || request.host === MAIN_HOST) return MAIN_RESOLVED
  const front = matchFront(request, await loadFronts(), { dev: import.meta.env.DEV })
  if (!front || front.slug === MAIN_FRONT) return MAIN_RESOLVED
  return {
    info: {
      slug: front.slug,
      name: front.name,
      origin: frontOrigin(front, request),
      isMain: false,
      indexable: front.indexable,
    },
    overrides: servedOverrides(front),
  }
}

/**
 * True when this front switches Writing off. Main's own switch is enforced by
 * the database; a front's is not, so article reads check this as well.
 */
export const hidesWriting = (front: ResolvedFront) => front.overrides.showWriting === false

/** True when this front switches testimonials off. Like Writing, the database only knows Main's switch. */
export const hidesTestimonials = (front: ResolvedFront) => front.overrides.showTestimonials === false

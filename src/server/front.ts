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
import { getRequestHeader } from '@tanstack/react-start/server'

import { MAIN_FRONT, MAIN_FRONT_INFO, normalizeFrontOverrides } from '@/lib/fronts'
import { createFrontsLoader, frontOrigin, matchFront, parseRequestHost } from '@/server/front-host'
import { storedFileUrl } from '@/server/storage'
import { getPublicClient } from '@/server/supabase'
import type { FrontInfo, FrontOverrides } from '@/lib/fronts'

export interface ResolvedFront {
  info: FrontInfo
  /** What this front changes about Main's settings. Always empty for Main. */
  overrides: FrontOverrides
}

export const MAIN_RESOLVED: ResolvedFront = { info: MAIN_FRONT_INFO, overrides: {} }

const CACHE_MS = 60_000
const RETRY_MS = 5_000
const LOOKUP_TIMEOUT_MS = 3_000

/** The enabled fronts, read at most once a minute per server instance. */
const loadFronts = createFrontsLoader(
  async () => {
    // RLS returns enabled fronts only to the public client; the filter says so explicitly.
    const { data, error } = await getPublicClient()
      .from('fronts')
      .select('slug, name, host, enabled, indexable, settings')
      .eq('enabled', true)
      .abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))
    if (error) throw new Error(error.message)
    return data
  },
  { ttlMs: CACHE_MS, retryMs: RETRY_MS, onError: (err) => console.error('[front] could not read fronts', err) },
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

export async function resolveFront(): Promise<ResolvedFront> {
  const request = requestHost()
  if (!request.host || request.host === MAIN_HOST) return MAIN_RESOLVED
  const front = matchFront(request, await loadFronts(), { dev: import.meta.env.DEV })
  if (!front || front.slug === MAIN_FRONT) return MAIN_RESOLVED
  const overrides = normalizeFrontOverrides(front.settings)
  // A résumé that /resume could not serve (not in this project's storage) must not replace Main's working one.
  if (overrides.resume && !storedFileUrl(overrides.resume)) delete overrides.resume
  return {
    info: {
      slug: front.slug,
      name: front.name,
      origin: frontOrigin(front, request),
      isMain: false,
      indexable: front.indexable,
    },
    overrides,
  }
}

/**
 * True when this front switches Writing off. Main's own switch is enforced by
 * the database; a front's is not, so article reads check this as well.
 */
export const hidesWriting = (front: ResolvedFront) => front.overrides.showWriting === false

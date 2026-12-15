/**
 * Works out which front a request is for. Server-only.
 *
 * Contract: `resolveFront()` never throws. An unknown host, a disabled front or
 * a database error all answer Main. The front comes from the request host only,
 * never from client input, so a cached page is always tied to its address.
 */
import { getRequestHeader } from '@tanstack/react-start/server'

import { MAIN_FRONT, MAIN_FRONT_INFO, normalizeFrontOverrides } from '@/lib/fronts'
import { frontOrigin, matchFront, parseRequestHost } from '@/server/front-host'
import { getPublicClient } from '@/server/supabase'
import type { FrontInfo, FrontOverrides } from '@/lib/fronts'
import type { FrontRecord } from '@/server/front-host'

export interface ResolvedFront {
  info: FrontInfo
  /** What this front changes about Main's settings. Always empty for Main. */
  overrides: FrontOverrides
}

export const MAIN_RESOLVED: ResolvedFront = { info: MAIN_FRONT_INFO, overrides: {} }

const CACHE_MS = 60_000

let cache: { at: number; fronts: Array<FrontRecord> } | undefined
let pending: Promise<Array<FrontRecord>> | undefined
let failing = false

async function fetchFronts(): Promise<Array<FrontRecord>> {
  let fronts: Array<FrontRecord> = []
  try {
    // RLS returns enabled fronts only to the public client; the filter says so explicitly.
    const { data, error } = await getPublicClient()
      .from('fronts')
      .select('slug, name, host, enabled, indexable, settings')
      .eq('enabled', true)
    if (error) throw new Error(error.message)
    fronts = data
    failing = false
  } catch (err) {
    // Log the first failure only; the cache below stops a retry on every request.
    if (!failing) console.error('[front] could not read fronts, serving Main', err)
    failing = true
  }
  cache = { at: Date.now(), fronts }
  return fronts
}

/** The enabled fronts, read at most once a minute per server instance. */
function loadFronts(): Promise<Array<FrontRecord>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.fronts)
  pending ??= fetchFronts().finally(() => {
    pending = undefined
  })
  return pending
}

export async function resolveFront(): Promise<ResolvedFront> {
  try {
    const request = parseRequestHost(getRequestHeader('x-forwarded-host'), getRequestHeader('host'))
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
      overrides: normalizeFrontOverrides(front.settings),
    }
  } catch (err) {
    console.error('[front] could not resolve the front, serving Main', err)
    return MAIN_RESOLVED
  }
}

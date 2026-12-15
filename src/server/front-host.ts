/**
 * Pure host handling for `resolveFront()`: no request, database or env access,
 * so it can be unit tested directly.
 */

/** The columns of `fronts` the resolver needs. */
export interface FrontRecord {
  slug: string
  name: string
  host: string | null
  enabled: boolean
  indexable: boolean
  settings: unknown
}

export interface RequestHost {
  /** Lower case, no port, no leading "www.": the form stored in `fronts.host`. */
  host: string
  /** Port from the request, if any. Only used to build local dev origins. */
  port: string | null
}

/**
 * Reads the host a visitor used from the `host` header. `x-forwarded-host` is
 * deliberately ignored: a visitor can send it themselves, and a cached page
 * for one address must never be picked by a header the visitor controls. On
 * Vercel `host` is already the domain the visitor typed.
 */
export function parseRequestHost(host: string | null | undefined): RequestHost {
  const raw = (host?.split(',')[0].trim() ?? '').toLowerCase()
  // "[::1]:3000" keeps its brackets; a bare name or IPv4 loses its ":port".
  const match = /^(\[[^\]]*\]|[^:]*)(?::(\d+))?$/.exec(raw)
  const name = (match?.[1] ?? raw).replace(/\.$/, '').replace(/^www\./, '')
  return { host: name, port: match?.[2] ?? null }
}

const DEV_SUFFIX = '.localhost'

/**
 * The enabled front for a host, or null for Main. Exact match on `fronts.host`;
 * in local dev, "<slug>.localhost" also selects the front with that slug.
 */
export function matchFront(
  { host }: RequestHost,
  fronts: ReadonlyArray<FrontRecord>,
  { dev }: { dev: boolean },
): FrontRecord | null {
  if (!host) return null
  const enabled = fronts.filter((f) => f.enabled)
  const exact = enabled.find((f) => f.host === host)
  if (exact) return exact
  if (dev && host.endsWith(DEV_SUFFIX)) {
    const slug = host.slice(0, -DEV_SUFFIX.length)
    return enabled.find((f) => f.slug === slug) ?? null
  }
  return null
}

const isLocal = (host: string) => host === 'localhost' || host.endsWith(DEV_SUFFIX) || host === '127.0.0.1'

/**
 * Origin for a non-Main front. A front matched by its stored host uses that
 * host over https; a local dev host keeps http and the port it was opened on.
 */
export function frontOrigin(front: FrontRecord, request: RequestHost): string {
  if (front.host && front.host === request.host && !isLocal(front.host)) return `https://${front.host}`
  const port = request.port ? `:${request.port}` : ''
  return `${isLocal(request.host) ? 'http' : 'https'}://${request.host}${port}`
}

export interface FrontsLoaderOptions {
  /** How long a good list is reused. */
  ttlMs: number
  /** How soon to try again after a failed read, while the last good list is served. */
  retryMs: number
  /**
   * The oldest a list may get while reads keep failing. Past this the loader
   * rejects again, so a front the owner switched off (or an address they
   * changed) cannot stay up for the whole of a long outage.
   */
  maxStaleMs: number
  now?: () => number
  onError?: (err: unknown) => void
}

/**
 * Caches the list of fronts. A failed read is never remembered as "no fronts":
 * with an earlier good list no older than `maxStaleMs` it keeps serving that
 * list and retries shortly; otherwise it rejects, so the caller can fail the
 * request instead of showing the wrong front. Concurrent callers share one read.
 */
export function createFrontsLoader(
  read: () => Promise<Array<FrontRecord>>,
  { ttlMs, retryMs, maxStaleMs, now = Date.now, onError }: FrontsLoaderOptions,
): () => Promise<Array<FrontRecord>> {
  /** `readAt`: when the list was really read. `at`: when it was last (re)accepted for `ttlMs`. */
  let cache: { at: number; readAt: number; fronts: Array<FrontRecord> } | undefined
  let pending: Promise<Array<FrontRecord>> | undefined
  return () => {
    // The age limit holds inside the retry window too.
    if (cache && now() - cache.at < ttlMs && now() - cache.readAt < maxStaleMs) return Promise.resolve(cache.fronts)
    pending ??= read()
      .then(
        (fronts) => {
          cache = { at: now(), readAt: now(), fronts }
          return fronts
        },
        (err: unknown) => {
          onError?.(err)
          if (cache && now() - cache.readAt >= maxStaleMs) cache = undefined
          if (!cache) throw err
          cache = { ...cache, at: now() - ttlMs + retryMs }
          return cache.fronts
        },
      )
      .finally(() => {
        pending = undefined
      })
    return pending
  }
}

/** Origin of the address the request came in on (https, except local dev hosts). */
export function requestOrigin(request: RequestHost): string {
  const port = request.port ? `:${request.port}` : ''
  return `${isLocal(request.host) ? 'http' : 'https'}://${request.host}${port}`
}

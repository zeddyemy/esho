/**
 * Same-origin résumé delivery and upload. Server-only.
 *
 * Some ISPs, office networks and VPN DNS filters block *.supabase.co, so
 * visitors get the PDF from esho.dev/resume (streamed from Storage by the
 * server) and the admin can upload through esho.dev as well.
 */
import { RESUME_SAME_ORIGIN_MAX_BYTES, normalizePdfFilename } from '@/constants/uploads'
import { getAdmin } from '@/server/auth'
import { ROBOTS_NOINDEX } from '@/lib/seo-front'
import { resolveFront } from '@/server/front'
import { findSettings } from '@/server/repository'
import { storeFile, storedFileUrl } from '@/server/storage'
import type { FileAsset } from '@/types'

/** Same 60 s CDN window as public pages, so a new upload is live within a minute. */
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=60'
const NO_STORE = 'no-store'
const PRIVATE = 'private, no-store'
const UPSTREAM_TIMEOUT_MS = 10_000


const text = (body: string, status: number, cache: string) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': cache } })

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  })

/** RFC 5987 encoding for `filename*`. */
const encodeRfc5987 = (value: string) =>
  encodeURIComponent(value).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

/**
 * `inline` Content-Disposition with a header-safe name: a plain-ASCII
 * `filename` for old clients plus a UTF-8 `filename*` (keeps "Résumé").
 */
export function resumeDisposition(filename?: string | null): string {
  const base = (filename ?? '').replace(/\.pdf$/i, '')
  const cleaned = Array.from(base)
    .map((ch) => (ch < ' ' || ch === '\u007f' ? ' ' : '"\\/'.includes(ch) ? '' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  // Trim by code point so an emoji is never split (that would break encodeURIComponent).
  const unicode = Array.from(cleaned).slice(0, 80).join('').trim() || 'resume'
  const ascii =
    unicode
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '')
      .replace(/["\\/;%*?<>|:]+/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'resume'
  return `inline; filename="${ascii}.pdf"; filename*=UTF-8''${encodeRfc5987(`${unicode}.pdf`)}`
}

/**
 * GET/HEAD /resume: streams the published résumé PDF from Storage. A front
 * with its own résumé serves that one; otherwise Main's (merged in findSettings).
 *
 * While the signed-in owner previews a front, the links say
 * "/resume?preview=<slug>" (so the CDN's copy of Main's PDF is not used) and
 * this answers with the previewed front's résumé, never cached anywhere.
 */
export async function serveResume(request: Request): Promise<Response> {
  const head = request.method === 'HEAD'

  let resume: FileAsset | null
  let indexable: boolean
  /** Every answer to a preview is private: a shared cache must never keep it. */
  let cache = PUBLIC_CACHE
  try {
    const front = await resolveFront({ allowPreview: true })
    if (front.info.preview) cache = PRIVATE
    const settings = await findSettings(front)
    indexable = front.info.indexable
    resume = settings.showResume ? settings.resume : null
  } catch (err) {
    console.error('[resume] settings unavailable', err)
    return text('The résumé is temporarily unavailable. Please try again shortly.', 503, NO_STORE)
  }
  if (!resume) return text('No résumé is published right now.', 404, cache)

  const source = storedFileUrl(resume)
  if (!source) {
    console.error('[resume] stored résumé is not in this project’s Storage', resume.publicId ?? resume.url)
    return text('The résumé is temporarily unavailable. Please try again shortly.', 502, NO_STORE)
  }

  // The timeout covers waiting for the response headers, not the body stream.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  let upstream: Response
  try {
    upstream = await fetch(source, { method: head ? 'HEAD' : 'GET', redirect: 'error', signal: controller.signal })
  } catch (err) {
    console.error('[resume] storage fetch failed', err)
    return text('The résumé is temporarily unavailable. Please try again shortly.', 502, NO_STORE)
  } finally {
    clearTimeout(timer)
  }
  if (!upstream.ok) {
    console.error('[resume] storage responded', upstream.status, source)
    await upstream.body?.cancel().catch(() => undefined)
    return text('The résumé is temporarily unavailable. Please try again shortly.', 502, NO_STORE)
  }

  const headers = new Headers({
    'Content-Type': 'application/pdf',
    'Content-Disposition': resumeDisposition(resume.filename),
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  })
  // The pages of a hidden front say noindex; a PDF needs the header to say the same.
  if (!indexable) headers.set('X-Robots-Tag', ROBOTS_NOINDEX)
  // Node fetch decompresses encoded responses while keeping the compressed Content-Length.
  const encoded = Boolean(upstream.headers.get('content-encoding'))
  for (const name of encoded ? ['ETag', 'Last-Modified'] : ['Content-Length', 'ETag', 'Last-Modified']) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  if (head) await upstream.body?.cancel().catch(() => undefined)
  return new Response(head ? null : upstream.body, { status: 200, headers })
}

/** Reads the request body, refusing anything larger than `max` bytes. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > max) return null
  if (!request.body) return new Uint8Array()

  const reader = request.body.getReader()
  const chunks: Array<Uint8Array> = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** PDF header (`%PDF-x.y`) in the first 1 KB and `%%EOF` in the last 1 KB (ISO 32000-1). */
function looksLikePdf(bytes: Uint8Array) {
  if (bytes.byteLength < 32) return false
  const decoder = new TextDecoder('latin1')
  const head = decoder.decode(bytes.subarray(0, 1024))
  if (!/%PDF-\d\.\d/.test(head)) return false
  const tail = decoder.decode(bytes.subarray(Math.max(0, bytes.byteLength - 1024)))
  return tail.includes('%%EOF')
}

/** Browsers send these on same-origin XHR; a mismatch means another site. */
function isCrossSite(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return true
  const origin = request.headers.get('origin')
  if (!origin) return false
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(',')[0].trim()
  try {
    return new URL(origin).host !== host
  } catch {
    return true
  }
}

/**
 * POST /api/admin/upload-resume: admin-only same-origin PDF upload.
 * Body is the raw PDF (`Content-Type: application/pdf`, which also stops plain
 * HTML forms from posting here), the original name is in `X-File-Name`.
 */
export async function receiveResumeUpload(request: Request): Promise<Response> {
  if (isCrossSite(request)) return json({ error: 'Forbidden' }, 403)
  if ((request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase() !== 'application/pdf') {
    return json({ error: 'Upload a PDF file.' }, 415)
  }

  const admin = await getAdmin()
  if (!admin) return json({ error: 'Your session has expired. Sign in again.' }, 401)

  let filename = 'resume.pdf'
  try {
    filename = normalizePdfFilename(decodeURIComponent(request.headers.get('x-file-name') ?? ''))
  } catch {
    // Keep the default name.
  }

  const bytes = await readCapped(request, RESUME_SAME_ORIGIN_MAX_BYTES)
  if (!bytes) return json({ error: 'Keep the PDF under 4 MB for this upload.' }, 413)
  if (bytes.byteLength === 0 || !looksLikePdf(bytes)) return json({ error: 'That file is not a valid PDF.' }, 400)

  try {
    const stored = await storeFile(filename, bytes)
    return json({ ...stored, filename, bytes: bytes.byteLength }, 200)
  } catch (err) {
    console.error('[resume] upload to storage failed', err)
    return json({ error: 'Storage is unavailable right now. Please try again.' }, 502)
  }
}

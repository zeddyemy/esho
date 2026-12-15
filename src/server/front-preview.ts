/**
 * Preview of a front for the signed-in admin. Pure decision logic with the
 * cookie, sign-in check and database read passed in, so it can be unit tested
 * without a request.
 *
 * The cookie only names a front; it never grants anything. A previewed front
 * is returned only when the caller allows preview (page server functions do;
 * raw routes with public cache headers never do) AND a real admin session is
 * present AND that admin can read the front.
 */
import { FRONT_SLUG_PATTERN } from '@/lib/front-admin'
import { MAIN_FRONT } from '@/lib/front-merge'
import type { FrontRecord } from '@/server/front-host'

export const PREVIEW_COOKIE = 'esho_front_preview'
/** How long a preview lasts before the owner has to start it again. */
export const PREVIEW_MAX_AGE_S = 2 * 60 * 60

export interface PreviewDeps<TAdmin> {
  allowPreview: boolean
  /** The preview cookie's value, if any. */
  cookie: string | undefined
  /** The signed-in admin, or null. Called only when a cookie is present. */
  getAdmin: () => Promise<TAdmin | null>
  /** Reads a front by slug as that admin (switched-off fronts included). */
  readFront: (admin: TAdmin, slug: string) => Promise<FrontRecord | null>
}

/** The front to preview, or null to ignore the cookie completely and resolve the front as usual. */
export async function pickPreviewFront<TAdmin>({ allowPreview, cookie, getAdmin, readFront }: PreviewDeps<TAdmin>) {
  if (!allowPreview || !cookie) return null
  const slug = cookie.trim()
  if (!FRONT_SLUG_PATTERN.test(slug) || slug === MAIN_FRONT) return null
  const admin = await getAdmin().catch(() => null)
  if (!admin) return null
  const front = await readFront(admin, slug).catch(() => null)
  return front && front.slug === slug ? front : null
}

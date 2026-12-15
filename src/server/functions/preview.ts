import { createServerFn } from '@tanstack/react-start'
import { deleteCookie } from '@tanstack/react-start/server'

import { PREVIEW_COOKIE } from '@/server/front-preview'

/** Ends the owner's preview of a front. Needs no sign-in: it only removes the cookie. */
export const endFrontPreview = createServerFn({ method: 'POST' }).handler(() => {
  deleteCookie(PREVIEW_COOKIE, { path: '/' })
  return { ok: true as const }
})

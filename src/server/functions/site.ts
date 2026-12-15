import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { MAIN_RESOLVED, hidesTestimonials, resolveFront } from '@/server/front'
import {
  findAboutContent,
  findContactContent,
  findExperiences,
  findHomeContent,
  findPageHeader,
  findSettings,
  findStackGroups,
  findTestimonials,
} from '@/server/repository'

// The front comes from the request host (server functions run on the page's
// own address), never from client input. Page functions also honour the
// signed-in owner's preview cookie (see server/front-preview.ts).
const pageFront = () => resolveFront({ allowPreview: true })

export const getSettings = createServerFn({ method: 'GET' }).handler(async () => findSettings(await pageFront()))

/**
 * Main's settings whatever address the request came in on. The admin edits
 * Main, so its screens must never show (or wait on) the front of the host.
 */
export const getMainSettings = createServerFn({ method: 'GET' }).handler(() => findSettings(MAIN_RESOLVED))

export const getHomeContent = createServerFn({ method: 'GET' }).handler(async () => findHomeContent(await pageFront()))

export const getAboutContent = createServerFn({ method: 'GET' }).handler(async () => findAboutContent(await pageFront()))

export const getContactContent = createServerFn({ method: 'GET' }).handler(async () =>
  findContactContent(await pageFront()),
)

export const getPageHeader = createServerFn({ method: 'GET' })
  .validator(z.object({ page: z.enum(['work', 'writing']) }))
  .handler(async ({ data }) => findPageHeader(data.page, await pageFront()))

export const getExperiences = createServerFn({ method: 'GET' }).handler(async () => findExperiences(await pageFront()))

export const getStackGroups = createServerFn({ method: 'GET' }).handler(async () => findStackGroups(await pageFront()))

/** A front can switch testimonials off for itself; the database only enforces Main's switch. */
export const getTestimonials = createServerFn({ method: 'GET' }).handler(async () => {
  const front = await pageFront()
  return hidesTestimonials(front) ? [] : findTestimonials(front)
})

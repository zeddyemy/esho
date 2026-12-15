import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { MAIN_RESOLVED, resolveFront } from '@/server/front'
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
// own address), never from client input.

export const getSettings = createServerFn({ method: 'GET' }).handler(async () => findSettings(await resolveFront()))

/**
 * Main's settings whatever address the request came in on. The admin edits
 * Main, so its screens must never show (or wait on) the front of the host.
 */
export const getMainSettings = createServerFn({ method: 'GET' }).handler(() => findSettings(MAIN_RESOLVED))

export const getHomeContent = createServerFn({ method: 'GET' }).handler(async () => findHomeContent(await resolveFront()))

export const getAboutContent = createServerFn({ method: 'GET' }).handler(async () => findAboutContent(await resolveFront()))

export const getContactContent = createServerFn({ method: 'GET' }).handler(async () =>
  findContactContent(await resolveFront()),
)

export const getPageHeader = createServerFn({ method: 'GET' })
  .validator(z.object({ page: z.enum(['work', 'writing']) }))
  .handler(async ({ data }) => findPageHeader(data.page, await resolveFront()))

export const getExperiences = createServerFn({ method: 'GET' }).handler(() => findExperiences())

export const getStackGroups = createServerFn({ method: 'GET' }).handler(() => findStackGroups())

export const getTestimonials = createServerFn({ method: 'GET' }).handler(() => findTestimonials())

import { createServerFn } from '@tanstack/react-start'
import { notFound } from '@tanstack/react-router'
import { z } from 'zod'

import { hidesWriting, resolveFront } from '@/server/front'
import { findPostBySlug, findPosts, findProjectBySlug, findProjects } from '@/server/repository'

// Page functions honour the signed-in owner's preview cookie (see server/front-preview.ts).
const pageFront = () => resolveFront({ allowPreview: true })

const slug = z.object({ slug: z.string().min(1).max(120) })

export const getProjects = createServerFn({ method: 'GET' })
  .validator(z.object({ featured: z.boolean().optional() }))
  .handler(async ({ data }) => findProjects(data, await pageFront()))

export const getProject = createServerFn({ method: 'GET' })
  .validator(slug)
  .handler(async ({ data }) => {
    // A project hidden on this front has no page here.
    const result = await findProjectBySlug(data.slug, await pageFront())
    if (!result) throw notFound()
    return result
  })

export const getPosts = createServerFn({ method: 'GET' })
  .validator(z.object({ limit: z.number().int().min(1).max(50).optional() }))
  .handler(async ({ data }) => (hidesWriting(await pageFront()) ? [] : findPosts(data)))

export const getPost = createServerFn({ method: 'GET' })
  .validator(slug)
  .handler(async ({ data }) => {
    // A front that switches Writing off has no articles at all, not just no list.
    if (hidesWriting(await pageFront())) throw notFound()
    const result = await findPostBySlug(data.slug)
    if (!result) throw notFound()
    return result
  })

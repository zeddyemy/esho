import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { mergeSection } from '@/lib/front-merge'
import { frontInput, frontSlugSchema } from '@/lib/schemas/fronts'
import { updateContentSchema } from '@/lib/schemas/content'
import { seedAbout, seedContact, seedHome, seedWorkHeader, seedWritingHeader } from '@/lib/seed/site'
import { requireFront, requireOtherFront } from '@/server/front-admin'
import { destroyReplacedImages, findSectionReferences } from '@/server/media-cleanup'
import { MAIN_RESOLVED } from '@/server/front'
import { adminMiddleware } from '@/server/middleware'
import { findAboutContent, findContactContent, findHomeContent, findPageHeader } from '@/server/repository'
import type { ContentKey } from '@/lib/schemas/content'

const CONTENT_KEYS = [
  'home.hero',
  'home.intro',
  'home.capabilities',
  'home.cta',
  'about.main',
  'contact.main',
  'work.header',
  'writing.header',
] as const satisfies ReadonlyArray<ContentKey>

/** Seed default of each section, so a stored row with missing fields still fills every field. */
const SEEDS = {
  'home.hero': seedHome.hero,
  'home.intro': seedHome.intro,
  'home.capabilities': seedHome.capabilities,
  'home.cta': seedHome.cta,
  'about.main': seedAbout,
  'contact.main': seedContact,
  'work.header': seedWorkHeader,
  'writing.header': seedWritingHeader,
}

export type AdminContent = { [K in ContentKey]: (typeof SEEDS)[K] }

/** All of Main's editable sections, with seed defaults filled in for anything missing. */
async function mainContent(): Promise<AdminContent> {
  const [home, { storyHtml: _html, ...about }, contact, work, writing] = await Promise.all([
    findHomeContent(MAIN_RESOLVED),
    findAboutContent(MAIN_RESOLVED),
    findContactContent(MAIN_RESOLVED),
    findPageHeader('work', MAIN_RESOLVED),
    findPageHeader('writing', MAIN_RESOLVED),
  ])
  return {
    'home.hero': home.hero,
    'home.intro': home.intro,
    'home.capabilities': home.capabilities,
    'home.cta': home.cta,
    'about.main': about,
    'contact.main': contact,
    'work.header': work,
    'writing.header': writing,
  }
}

/** All of Main's editable sections, with seed defaults filled in for anything missing. */
export const getAdminContent = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(() => mainContent())

/**
 * A front's page sections: Main's values (shown while a section follows Main,
 * and the starting point for "Customise") plus the sections this front has
 * customised. Read with the admin's client, which sees fronts that are off.
 */
export const getFrontContent = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .validator(z.object({ front: frontSlugSchema }))
  .handler(async ({ data: { front }, context: { db } }) => {
    requireOtherFront(front)
    await requireFront(db, front)
    const [main, rows] = await Promise.all([
      mainContent(),
      db.from('page_content').select('page, section, data').eq('front', front).neq('page', 'site'),
    ])
    if (rows.error) throw new Error(rows.error.message)
    const own: Partial<AdminContent> = {}
    for (const row of rows.data) {
      const key = `${row.page}.${row.section}`
      if ((CONTENT_KEYS as ReadonlyArray<string>).includes(key)) {
        const k = key as ContentKey
        ;(own as Record<string, unknown>)[k] = mergeSection(row.data, SEEDS[k])
      }
    }
    return { main, own }
  })

export const updateContent = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateContentSchema.and(frontInput))
  .handler(async ({ data: { key, data, front }, context: { db } }) => {
    await requireFront(db, front)
    const [page, section] = key.split('.')
    const { data: before } = await db
      .from('page_content')
      .select('data')
      .eq('front', front)
      .eq('page', page)
      .eq('section', section)
      .maybeSingle()

    const { error } = await db
      .from('page_content')
      .upsert({ front, page, section, data }, { onConflict: 'front,page,section' })
    if (error) throw new Error(error.message)

    // Another front's copy of this section may still show the old image (customising copies Main's).
    await destroyReplacedImages(db, before?.data, data, await findSectionReferences(db, { front, page, section }))
    return { ok: true as const }
  })

/** "Reset to Main": deletes the front's own copy of one section, so it follows Main again. */
export const resetContent = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(z.object({ front: frontSlugSchema, key: z.enum(CONTENT_KEYS) }))
  .handler(async ({ data: { front, key }, context: { db } }) => {
    requireOtherFront(front)
    await requireFront(db, front)
    const [page, section] = key.split('.')
    const { data: before, error } = await db
      .from('page_content')
      .delete()
      .eq('front', front)
      .eq('page', page)
      .eq('section', section)
      .select('data')
      .maybeSingle()
    if (error) throw new Error(error.message)

    await destroyReplacedImages(db, before?.data, null, await findSectionReferences(db, { front, page, section }))
    return { ok: true as const }
  })

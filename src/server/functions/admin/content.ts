import { createServerFn } from '@tanstack/react-start'

import { updateContentSchema } from '@/lib/schemas/content'
import { destroyReplacedImages } from '@/server/media-cleanup'
import { MAIN_FRONT } from '@/lib/fronts'
import { MAIN_RESOLVED } from '@/server/front'
import { adminMiddleware } from '@/server/middleware'
import { findAboutContent, findContactContent, findHomeContent, findPageHeader } from '@/server/repository'

/** All of Main's editable sections, with seed defaults filled in for anything missing. */
export const getAdminContent = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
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
  })

export const updateContent = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateContentSchema)
  .handler(async ({ data: { key, data }, context: { db } }) => {
    const [page, section] = key.split('.')
    const { data: before } = await db
      .from('page_content')
      .select('data')
      .eq('front', MAIN_FRONT)
      .eq('page', page)
      .eq('section', section)
      .maybeSingle()

    const { error } = await db
      .from('page_content')
      .upsert({ front: MAIN_FRONT, page, section, data }, { onConflict: 'front,page,section' })
    if (error) throw new Error(error.message)

    await destroyReplacedImages(db, before?.data, data)
    return { ok: true as const }
  })

import { createServerFn } from '@tanstack/react-start'

import { applyPresentation } from '@/lib/front-admin'
import { updateFrontPresentationSchema } from '@/lib/schemas/fronts'
import { settingsSchema } from '@/lib/schemas/settings'
import { saveFrontOverrides } from '@/server/front-admin'
import { destroyRemovedImages } from '@/server/cloudinary'
import { findFrontReferences } from '@/server/media-cleanup'
import { toSettings } from '@/server/mappers'
import { adminMiddleware } from '@/server/middleware'
import { removeFiles } from '@/server/storage'
import type { SettingsInput } from '@/lib/schemas/settings'
import type { FileAsset } from '@/types'

/** Settings in the editable form shape (socials always have every key). */
export const getAdminSettings = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async ({ context: { db } }): Promise<SettingsInput> => {
    const { data, error } = await db.from('site_settings').select('*').eq('id', 1).single()
    if (error) throw new Error(error.message)
    const s = toSettings(data)
    return {
      brandName: s.brandName,
      ownerName: s.ownerName,
      roleTitle: s.roleTitle,
      tagline: s.tagline,
      logo: s.logo,
      portrait: s.portrait,
      availability: s.availability,
      openToWork: s.openToWork,
      email: s.email,
      phones: s.phones,
      whatsapp: s.whatsapp,
      location: s.location,
      socials: {
        github: s.socials.github ?? '',
        linkedin: s.socials.linkedin ?? '',
        x: s.socials.x ?? '',
        instagram: s.socials.instagram ?? '',
        youtube: s.socials.youtube ?? '',
        dribbble: s.socials.dribbble ?? '',
        medium: s.socials.medium ?? '',
      },
      resume: s.resume,
      footerNote: s.footerNote,
      showWriting: s.showWriting,
      showTestimonials: s.showTestimonials,
      showResume: s.showResume,
    }
  })

export const updateSettings = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(settingsSchema)
  .handler(async ({ data, context: { db } }) => {
    const { data: before } = await db.from('site_settings').select('logo, portrait, resume').eq('id', 1).single()

    const socials = Object.fromEntries(Object.entries(data.socials).filter(([, v]) => v))
    const { error } = await db
      .from('site_settings')
      .update({
        brand_name: data.brandName,
        owner_name: data.ownerName,
        role_title: data.roleTitle,
        tagline: data.tagline,
        logo: data.logo,
        portrait: data.portrait,
        availability: data.availability,
        open_to_work: data.openToWork,
        email: data.email,
        phones: data.phones.map((p) => p.trim()).filter(Boolean),
        whatsapp: data.whatsapp,
        location: data.location,
        socials,
        resume: data.resume,
        footer_note: data.footerNote,
        show_writing: data.showWriting,
        show_testimonials: data.showTestimonials,
        show_resume: data.showResume,
      })
      .eq('id', 1)
    if (error) throw new Error(error.message)

    // A front may still use the portrait or résumé Main just replaced. If that
    // cannot be checked nothing is deleted now; the scheduled sweep tidies up.
    const usedByFronts = await findFrontReferences(db)
    if (usedByFronts) {
      await destroyRemovedImages(
        { logo: before?.logo, portrait: before?.portrait },
        { logo: data.logo, portrait: data.portrait },
        usedByFronts,
      )
      const oldId = (before?.resume as FileAsset | null | undefined)?.publicId
      if (oldId && oldId !== data.resume?.publicId && !usedByFronts.has(oldId)) await removeFiles([oldId])
    }
    return { ok: true as const }
  })

/**
 * Saves "How this front presents you" into the front's overrides. Empty fields
 * and switches left off follow Main, so their keys are removed. Uploads are
 * never deleted here: the scheduled clean-up removes files once nothing uses them.
 */
export const updateFrontSettings = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(updateFrontPresentationSchema)
  .handler(async ({ data: { front, values }, context: { db } }) => {
    await saveFrontOverrides(db, front, (current) => applyPresentation(current, values))
    return { ok: true as const }
  })

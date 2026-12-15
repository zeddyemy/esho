import { z } from 'zod'

import { fileAssetSchema, imageAssetSchema, optionalText, text } from './common'
import { appearanceSchema } from './appearance'
import { FRONT_SLUG_PATTERN, isValidFrontHost, normalizeFrontHost } from '@/lib/front-admin'
import { MAIN_FRONT } from '@/lib/front-merge'
import { PLACEMENT_KINDS } from '@/lib/front-placement'

/** A front's short name as it arrives from the admin. */
export const frontSlugSchema = z.string().trim().regex(FRONT_SLUG_PATTERN, 'That front does not exist.')

/**
 * Input of every per-front admin function. The front is always named, Main
 * included: a save that does not say which front it is for is refused instead
 * of quietly landing on Main.
 */
export const frontInput = z.object({ front: frontSlugSchema })

export const frontNameSchema = text(40, 'Name')

export const createFrontSchema = z.object({
  name: frontNameSchema,
  slug: z
    .string()
    .trim()
    .regex(FRONT_SLUG_PATTERN, 'Use 2 to 31 lowercase letters, numbers or dashes, starting with a letter.')
    .refine((slug) => slug !== MAIN_FRONT, 'That short name belongs to Main. Choose another.'),
  seoTitle: optionalText(70),
})

/** The address as typed or pasted; "https://swe.esho.dev/" becomes "swe.esho.dev". Empty means "no address yet". */
export const frontHostSchema = z
  .string()
  .max(260)
  .transform(normalizeFrontHost)
  .refine((host) => host === '' || isValidFrontHost(host), 'Enter an address like swe.esho.dev')

export const updateFrontSchema = z.object({
  slug: frontSlugSchema,
  name: frontNameSchema,
  host: frontHostSchema,
  enabled: z.boolean(),
  indexable: z.boolean(),
})

export const frontPresentationSchema = z.object({
  roleTitle: optionalText(80),
  tagline: optionalText(120),
  availability: optionalText(100),
  openToWork: z.enum(['main', 'yes', 'no']),
  customPortrait: z.boolean(),
  portrait: imageAssetSchema.nullable(),
  customResume: z.boolean(),
  resume: fileAssetSchema.nullable(),
  hideWriting: z.boolean(),
  hideTestimonials: z.boolean(),
  hideResume: z.boolean(),
})

export const frontSeoSchema = z.object({
  title: optionalText(70),
  description: optionalText(170),
  customImage: z.boolean(),
  image: imageAssetSchema.nullable(),
})

export const updateFrontPresentationSchema = z.object({ front: frontSlugSchema, values: frontPresentationSchema })
export const updateFrontSeoSchema = z.object({ front: frontSlugSchema, values: frontSeoSchema })
export const updateFrontAppearanceSchema = z.object({ front: frontSlugSchema, values: appearanceSchema })

/** Which list of the shared library a front's choices are for. Main has none. */
export const placementKindInput = z.object({ front: frontSlugSchema, kind: z.enum(PLACEMENT_KINDS) })

/** One item's choices on a front. A choice that says nothing deletes the stored row. */
export const placementChoiceSchema = z.object({
  itemId: z.uuid(),
  hidden: z.boolean(),
  featured: z.boolean().nullable(),
  sortOrder: z.number().int().min(0).max(100_000).nullable(),
})

export const savePlacementsSchema = placementKindInput.extend({ choices: z.array(placementChoiceSchema).min(1).max(500) })

export type CreateFrontInput = z.infer<typeof createFrontSchema>
export type UpdateFrontInput = z.input<typeof updateFrontSchema>

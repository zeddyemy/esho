import { createServerFn } from '@tanstack/react-start'

import { soundtrackLookupSchema } from '@/lib/schemas/catalog'
import { serverEnv } from '@/server/env'
import { adminMiddleware } from '@/server/middleware'
import { lookupSoundtrack } from '@/server/soundtrack'
import type { SoundtrackLookup } from '@/server/soundtrack'

/**
 * Finds matching YouTube Music / Spotify / Apple Music links (and title/artist)
 * for a song link. Uses Odesli when `ODESLI_API_KEY` is set, otherwise a
 * keyless YouTube oEmbed + iTunes Search fallback.
 */
export const lookupSoundtrackLinks = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .validator(soundtrackLookupSchema)
  .handler(({ data }): Promise<SoundtrackLookup> => lookupSoundtrack(data.url, { odesliKey: serverEnv('ODESLI_API_KEY') }))

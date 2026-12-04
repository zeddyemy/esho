import { useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { LoaderCircle, WandSparkles, X } from 'lucide-react'
import { toast } from 'sonner'

import { FormSection } from '@/components/shared/admin/form-section'
import { Button } from '@/components/ui/button'
import { withForm } from '@/components/ui/custom/form'
import { EMPTY_SOUNDTRACK, SOUNDTRACK_FIELDS, SOUNDTRACK_LIMITS, hasSoundtrackInput, isSoundtrackLookupUrl } from '@/lib/soundtrack'
import { lookupSoundtrackLinks } from '@/server/functions/admin/soundtrack'
import type { PostInput } from '@/lib/schemas/catalog'
import type { SoundtrackField, SoundtrackFields } from '@/lib/soundtrack'

const defaultValues = {} as PostInput

/** The first link Auto-fill can start from (YouTube, then Spotify, then Apple Music). */
const lookupSource = (fields: SoundtrackFields) =>
  [fields.youtubeUrl, fields.spotifyUrl, fields.appleMusicUrl].map((v) => v.trim()).find(isSoundtrackLookupUrl)

/** Optional per-article song: YouTube link (played on the page), title, artist, note and other services. */
export const SoundtrackSection = withForm({
  defaultValues,
  render: function SoundtrackSectionRender({ form }) {
    const lookup = useMutation({ mutationFn: (url: string) => lookupSoundtrackLinks({ data: { url } }) })
    /** Bumped on every lookup and on Clear soundtrack; older responses are ignored. */
    const requestId = useRef(0)

    const autofill = async () => {
      const before = { ...form.getFieldValue('soundtrack') }
      const source = lookupSource(before)
      if (!source) {
        toast.error('Paste a YouTube Music or YouTube song link first.')
        return
      }
      const id = ++requestId.current
      let found: Awaited<ReturnType<typeof lookupSoundtrackLinks>>
      try {
        found = await lookup.mutateAsync(source)
      } catch (err) {
        if (id === requestId.current) toast.error(err instanceof Error ? err.message : 'Could not look up that song.')
        return
      }
      // Drop the answer if a newer lookup or Clear happened, or the link changed while it ran.
      const latest = form.getFieldValue('soundtrack')
      if (id !== requestId.current || lookupSource(latest) !== source) return

      // Never overwrite anything the owner typed while the lookup ran.
      const untouched = (key: SoundtrackField) => latest[key] === before[key]
      const filled: Array<string> = []
      const fill = (key: SoundtrackField, value: string | undefined, label: string, onlyIfEmpty: boolean) => {
        if (!value || value === latest[key] || !untouched(key)) return
        if (onlyIfEmpty && latest[key].trim()) return
        form.setFieldValue(`soundtrack.${key}`, value)
        filled.push(label)
      }
      fill('spotifyUrl', found.spotifyUrl, 'Spotify', false)
      fill('appleMusicUrl', found.appleMusicUrl, 'Apple Music', false)
      fill('youtubeUrl', found.youtubeUrl, 'YouTube', true)
      fill('title', found.title, 'title', true)
      fill('artist', found.artist, 'artist', true)
      if (filled.length) toast.success(`Filled in: ${filled.join(', ')}. Check them before saving.`)
      else if (found.spotifyUrl || found.appleMusicUrl) toast.success('Links are already up to date.')
      else toast.message('No Spotify or Apple Music match found. Add them by hand if you like.')
    }

    const clear = () => {
      // Cancels any lookup in flight so it cannot refill the cleared fields.
      requestId.current += 1
      for (const key of SOUNDTRACK_FIELDS) {
        if (form.getFieldValue(`soundtrack.${key}`) !== EMPTY_SOUNDTRACK[key]) form.setFieldValue(`soundtrack.${key}`, '')
      }
    }

    return (
      <FormSection
        title="Soundtrack"
        description="Optional. A song readers can play while they read. It never plays by itself. Leave every field empty for no soundtrack."
      >
        <div className="grid gap-3">
          <form.AppField name="soundtrack.youtubeUrl">
            {(f) => (
              <f.TextField
                label="YouTube Music or YouTube link"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={SOUNDTRACK_LIMITS.url}
                placeholder="https://music.youtube.com/watch?v=…"
                description="This is the version that plays on the page."
              />
            )}
          </form.AppField>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void autofill()} disabled={lookup.isPending}>
              {lookup.isPending ? <LoaderCircle className="animate-spin" /> : <WandSparkles />}
              {lookup.isPending ? 'Looking up' : 'Auto-fill links'}
            </Button>
            <p className="text-xs text-mute">Finds the Spotify and Apple Music links, plus the title and artist if empty.</p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <form.AppField name="soundtrack.title">
            {(f) => <f.TextField label="Song title" maxLength={SOUNDTRACK_LIMITS.title} autoComplete="off" />}
          </form.AppField>
          <form.AppField name="soundtrack.artist">
            {(f) => <f.TextField label="Artist" maxLength={SOUNDTRACK_LIMITS.artist} autoComplete="off" />}
          </form.AppField>
        </div>

        <form.AppField name="soundtrack.note">
          {(f) => (
            <f.TextareaField
              label="Why this track"
              rows={2}
              maxLength={SOUNDTRACK_LIMITS.note}
              placeholder="Optional. One line shown under the song."
            />
          )}
        </form.AppField>

        <div className="grid gap-5 sm:grid-cols-2">
          <form.AppField name="soundtrack.spotifyUrl">
            {(f) => (
              <f.TextField
                label="Spotify link"
                hint="Optional"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={SOUNDTRACK_LIMITS.url}
                placeholder="https://open.spotify.com/track/…"
              />
            )}
          </form.AppField>
          <form.AppField name="soundtrack.appleMusicUrl">
            {(f) => (
              <f.TextField
                label="Apple Music link"
                hint="Optional"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={SOUNDTRACK_LIMITS.url}
                placeholder="https://music.apple.com/…"
              />
            )}
          </form.AppField>
        </div>

        <form.Subscribe selector={(s) => hasSoundtrackInput(s.values.soundtrack)}>
          {(hasAny) =>
            hasAny ? (
              <div>
                <Button type="button" variant="ghost" size="sm" onClick={clear} className="text-mute hover:text-destructive">
                  <X /> Clear soundtrack
                </Button>
              </div>
            ) : null
          }
        </form.Subscribe>
      </FormSection>
    )
  },
})

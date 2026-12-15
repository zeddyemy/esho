import { useSuspenseQuery } from '@tanstack/react-query'
import { useStore } from '@tanstack/react-form'
import { toast } from 'sonner'

import { FormSection } from '@/components/shared/admin/form-section'
import { useAppForm } from '@/components/ui/custom/form'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { adminSettingsQuery, useUpdateFrontSettings } from '@/hooks/api/admin/settings'
import { presentationFromOverrides } from '@/lib/front-admin'
import { frontPresentationSchema } from '@/lib/schemas/fronts'

const SOCIAL_LABELS: Record<string, string> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  x: 'X (Twitter)',
  instagram: 'Instagram',
  youtube: 'YouTube',
  dribbble: 'Dribbble',
  medium: 'Medium',
}

/** Settings while a front other than Main is chosen: shared facts read-only, positioning per front. */
export default function FrontSettings({ slug }: { slug: string }) {
  const { data: main } = useSuspenseQuery(adminSettingsQuery())
  const { data: fronts } = useSuspenseQuery(adminFrontsQuery())
  const front = fronts.find((f) => f.slug === slug)
  const update = useUpdateFrontSettings(slug)

  const form = useAppForm({
    defaultValues: presentationFromOverrides(front?.overrides ?? {}),
    validators: { onSubmit: frontPresentationSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await update.mutateAsync(value)
        formApi.reset(value)
        toast.success('Saved. The front updates within a minute.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not save settings')
      }
    },
  })
  const values = useStore(form.store, (s) => s.values)
  const yesNo = (on: boolean) => (on ? 'Yes' : 'No')
  const socials = Object.entries(main.socials).filter(([, url]) => url)

  const about: Array<[string, string]> = [
    ['Brand', main.brandName],
    ['Your name', main.ownerName],
    ['Logo', main.logo ? 'Uploaded' : 'None'],
    ['Email', main.email],
    ['Phone', main.phones.join(', ') || 'None'],
    ['WhatsApp', main.whatsapp || 'None'],
    ['Location', main.location || 'None'],
    ['Social links', socials.map(([key]) => SOCIAL_LABELS[key] ?? key).join(', ') || 'None'],
    ['Footer note', main.footerNote || 'None'],
  ]

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppForm>
        <form.UnsavedChangesGuard />
      </form.AppForm>

      <FormSection title="About you" description="Facts about you are the same on every front. Edit them with Main chosen under Editing.">
        <dl className="grid gap-x-6 gap-y-3 border border-line bg-paper-2 p-4 text-sm sm:grid-cols-2">
          {about.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-mute">{label}</dt>
              <dd className="mt-0.5 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </FormSection>

      <FormSection
        title="How this front presents you"
        description="Leave a field empty to use Main's. The grey text shows what Main says now."
      >
        <form.AppField name="roleTitle">
          {(f) => <f.TextField label="Role" maxLength={80} placeholder={main.roleTitle} description="Shown under your portrait and in search results." />}
        </form.AppField>
        <form.AppField name="tagline">
          {(f) => <f.TextField label="Tagline" maxLength={120} placeholder={main.tagline || 'Main has no tagline'} hint="Optional" />}
        </form.AppField>
        <form.AppField name="availability">
          {(f) => <f.TextField label="Availability" maxLength={100} placeholder={main.availability || 'Main has no availability line'} />}
        </form.AppField>
        <form.AppField name="openToWork">
          {(f) => (
            <f.SelectField
              label="Open to new work"
              description="Shows a small pulsing dot next to your availability line."
              options={[
                { value: 'main', label: `Same as Main (${yesNo(main.openToWork)})` },
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ]}
            />
          )}
        </form.AppField>
      </FormSection>

      <FormSection title="Portrait" description="The photo in the homepage hero.">
        <form.AppField name="customPortrait">
          {(f) => <f.SwitchField label="Use a different portrait on this front" description="Off: this front shows Main's portrait." />}
        </form.AppField>
        {values.customPortrait ? (
          <form.AppField name="portrait">
            {(f) => <f.ImageField label="Portrait" folder="site" aspect="portrait" description="A tall photo works best. Leave it empty to show no portrait on this front." />}
          </form.AppField>
        ) : null}
      </FormSection>

      <FormSection title="Résumé" description="What visitors download on this front's About page, footer and /resume.">
        <form.AppField name="customResume">
          {(f) => <f.SwitchField label="Use a different résumé on this front" description="Off: this front offers Main's résumé." />}
        </form.AppField>
        {values.customResume ? (
          <form.AppField name="resume">
            {(f) => <f.FileField label="Résumé PDF" description="PDF, up to 10 MB. Leave it empty to offer no résumé on this front." />}
          </form.AppField>
        ) : null}
      </FormSection>

      <FormSection title="On this front" description="A front can hide what Main shows, but cannot show what Main hides.">
        <form.AppField name="hideWriting">
          {(f) => (
            <f.SwitchField
              label="Hide writing on this front"
              description={main.showWriting ? 'The Writing page, the nav link, the homepage articles and the articles themselves.' : 'Writing is already switched off on Main.'}
              disabled={!main.showWriting}
            />
          )}
        </form.AppField>
        <form.AppField name="hideTestimonials">
          {(f) => (
            <f.SwitchField
              label="Hide testimonials on this front"
              description={main.showTestimonials ? 'The quotes section on the homepage.' : 'Testimonials are already switched off on Main.'}
              disabled={!main.showTestimonials}
            />
          )}
        </form.AppField>
        <form.AppField name="hideResume">
          {(f) => (
            <f.SwitchField
              label="Hide the résumé download on this front"
              description={main.showResume ? 'The download links on the About page and in the footer.' : 'The résumé download is already switched off on Main.'}
              disabled={!main.showResume}
            />
          )}
        </form.AppField>
      </FormSection>

      <form.AppForm>
        <form.SaveBar />
      </form.AppForm>
    </form>
  )
}

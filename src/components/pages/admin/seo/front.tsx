import { useStore } from '@tanstack/react-form'
import { useSuspenseQuery } from '@tanstack/react-query'
import { toast } from 'sonner'

import { Preview } from './preview'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { FormSection } from '@/components/shared/admin/form-section'
import { useAppForm } from '@/components/ui/custom/form'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { adminSeoQuery, useUpdateFrontSeo } from '@/hooks/api/admin/seo'
import { adminSettingsQuery } from '@/hooks/api/admin/settings'
import { seoFromOverrides } from '@/lib/front-admin'
import { frontSeoSchema } from '@/lib/schemas/fronts'

/** SEO while a front is chosen: its own title, description and share image; the rest is Main's. */
export default function FrontSeo({ slug }: { slug: string }) {
  const { data: mainSeo } = useSuspenseQuery(adminSeoQuery())
  const { data: settings } = useSuspenseQuery(adminSettingsQuery())
  const { data: fronts } = useSuspenseQuery(adminFrontsQuery())
  const front = fronts.find((f) => f.slug === slug)
  const overrides = front?.overrides ?? {}
  const update = useUpdateFrontSeo(slug)

  const form = useAppForm({
    defaultValues: seoFromOverrides(overrides),
    validators: { onSubmit: frontSeoSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await update.mutateAsync(value)
        formApi.reset(value)
        toast.success('SEO saved. The front updates within a minute; link previews may take longer to refresh.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not save')
      }
    },
  })
  const values = useStore(form.store, (s) => s.values)

  const name = front?.name ?? slug
  const role = overrides.roleTitle ?? settings.roleTitle
  // Same rule as the public site: a typed Main title is kept; a blank one follows this front's role.
  const fallbackTitle = mainSeo.title || `${settings.ownerName} | ${role}`
  const usesMainTitle = !values.title.trim() && Boolean(mainSeo.title)

  return (
    <div className="max-w-5xl">
      <AdminPageHeader
        title="SEO"
        description={`How links to the ${name} front look in link previews on WhatsApp, LinkedIn, X and email, and in search results if you let search engines list it. Leave a field blank to use Main's.`}
      />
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

        <FormSection title="Homepage" description="What people see when you send them this front's address.">
          {usesMainTitle ? (
            <p className="border border-cobalt/30 bg-cobalt-soft p-3 text-sm">
              This front uses Main&apos;s title, &ldquo;{mainSeo.title}&rdquo;. Give it its own, so the link preview fits this front.
            </p>
          ) : null}
          <form.AppField name="title">
            {(f) => (
              <f.TextField
                label="Title"
                maxLength={70}
                placeholder={fallbackTitle}
                description={mainSeo.title ? `Blank uses Main's title.` : `Blank uses "${settings.ownerName} | ${role}".`}
              />
            )}
          </form.AppField>
          <form.AppField name="description">
            {(f) => (
              <f.TextareaField
                label="Description"
                rows={3}
                maxLength={170}
                placeholder={mainSeo.description}
                description="One or two sentences on who you are for this audience. Blank uses Main's."
              />
            )}
          </form.AppField>
          <form.AppField name="customImage">
            {(f) => <f.SwitchField label="Use a different share image on this front" description="Off: this front uses Main's share image." />}
          </form.AppField>
          {values.customImage ? (
            <form.AppField name="image">
              {(f) => (
                <f.ImageField
                  label="Share image"
                  folder="site"
                  aspect="landscape"
                  description="Ideally 1200 × 630. Leave it empty to use a generated card with this front's headline."
                />
              )}
            </form.AppField>
          ) : null}
          <Preview
            title={values.title || fallbackTitle}
            description={values.description || mainSeo.description}
            path="/"
            image={values.customImage ? values.image : mainSeo.image}
            ogPath="/og"
            address={front?.host ?? 'No address yet'}
          />
        </FormSection>

        <FormSection title="Shared with Main" description="Edit these with Main chosen under Editing.">
          <p className="text-sm text-ink-2">
            Other names, topics, other profiles, each page&apos;s title and description, and the search engine ownership codes are the same on every front.
            Articles always name Main&apos;s address as the original.
          </p>
        </FormSection>

        <form.AppForm>
          <form.SaveBar label="Save SEO" />
        </form.AppForm>
      </form>
    </div>
  )
}

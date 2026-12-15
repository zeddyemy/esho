import { Trash2 } from 'lucide-react'

import { ConfirmDelete } from '@/components/shared/admin/confirm-delete'
import { Button } from '@/components/ui/button'
import { useAppForm } from '@/components/ui/custom/form'
import { updateFrontSchema } from '@/lib/schemas/fronts'
import type { UpdateFrontInput } from '@/lib/schemas/fronts'
import type { AdminFront } from '@/server/functions/admin/fronts'

/** A front's name, address and switches, plus delete. Not used for Main. */
export function FrontForm({
  front,
  onSubmit,
  onDelete,
}: {
  front: AdminFront
  onSubmit: (value: UpdateFrontInput) => Promise<unknown>
  onDelete: () => void
}) {
  const form = useAppForm({
    defaultValues: {
      slug: front.slug,
      name: front.name,
      host: front.host ?? '',
      enabled: front.enabled,
      indexable: front.indexable,
    } satisfies UpdateFrontInput,
    validators: { onSubmit: updateFrontSchema },
    onSubmit: ({ value }) => onSubmit(value),
  })

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">{(f) => <f.TextField label="Name" maxLength={40} description="Only you see this, in the admin." />}</form.AppField>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Short name</p>
        <p className="text-sm text-mute">{front.slug} (cannot be changed)</p>
      </div>
      <form.AppField name="host">
        {(f) => (
          <f.TextField
            label="Address"
            maxLength={260}
            placeholder="e.g. swe.esho.dev"
            hint="Optional"
            description="Pasting a full link is fine. A new address also needs a DNS record and the domain added in Vercel first (see Fronts in the guide)."
          />
        )}
      </form.AppField>
      <form.AppField name="enabled">
        {(f) => (
          <f.SwitchField
            label="Switched on"
            description="On: visitors to its address see this front. Off: its address shows Main, and only you can see the front, using Preview. Switching on or off shows within a couple of minutes (up to ten if the database is briefly out of reach)."
          />
        )}
      </form.AppField>
      <form.AppField name="indexable">
        {(f) => (
          <f.SwitchField
            label="Let search engines list it"
            description="Off by default. Fronts are for people you send the link to, and listing them would compete with Main in search results."
          />
        )}
      </form.AppField>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form.AppForm>
          <form.SubmitButton className="w-fit">Save front</form.SubmitButton>
        </form.AppForm>
        <ConfirmDelete
          title={`Delete the ${front.name} front?`}
          description="This deletes the front and everything it changes: its own page sections, sections switches, settings, appearance and SEO. Messages sent from it are kept. Projects, articles and everything else shared with Main stay as they are. This cannot be undone."
          confirmLabel="Delete front"
          onConfirm={onDelete}
          trigger={
            <Button type="button" variant="ghost" className="text-mute hover:text-destructive">
              <Trash2 /> Delete front
            </Button>
          }
        />
      </div>
    </form>
  )
}

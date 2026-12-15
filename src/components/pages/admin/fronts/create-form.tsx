import { useRef } from 'react'

import { useAppForm } from '@/components/ui/custom/form'
import { suggestFrontSlug } from '@/lib/front-admin'
import { createFrontSchema } from '@/lib/schemas/fronts'
import type { CreateFrontInput } from '@/lib/schemas/fronts'

/** Name, short name (suggested from the name until edited by hand) and an optional search title. */
export function CreateFrontForm({ onSubmit }: { onSubmit: (value: CreateFrontInput) => Promise<unknown> }) {
  const slugEdited = useRef(false)
  const form = useAppForm({
    defaultValues: { name: '', slug: '', seoTitle: '' },
    validators: { onSubmit: createFrontSchema },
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
      <form.AppField
        name="name"
        listeners={{
          onChange: ({ value }) => {
            if (!slugEdited.current) form.setFieldValue('slug', suggestFrontSlug(value))
          },
        }}
      >
        {(f) => <f.TextField label="Name" maxLength={40} placeholder="e.g. Software engineer" autoFocus description="Only you see this, in the admin." />}
      </form.AppField>
      <form.AppField name="slug" listeners={{ onChange: () => (slugEdited.current = true) }}>
        {(f) => (
          <f.TextField
            label="Short name"
            maxLength={31}
            placeholder="e.g. swe"
            description="Lowercase letters, numbers and dashes. Used in the admin's address. It cannot be changed later."
          />
        )}
      </form.AppField>
      <form.AppField name="seoTitle">
        {(f) => (
          <f.TextField
            label="Title in search results and link previews"
            maxLength={70}
            hint="Optional"
            description="What people see when you send them this front's link. You can set it later on the SEO page."
          />
        )}
      </form.AppField>
      <p className="text-sm text-mute">
        A new front starts switched off and hidden from search engines. Until you change something, it looks exactly like Main.
      </p>
      <form.AppForm>
        <form.SubmitButton className="w-fit" pendingLabel="Creating">
          Create front
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}

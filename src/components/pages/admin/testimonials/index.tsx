import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { EyeOff, MessageSquareQuote, Plus } from 'lucide-react'

import { EditSheet } from '@/components/shared/admin/edit-sheet'
import { FrontPlacementRows } from '@/components/shared/admin/front-placement-rows'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { EmptyState, SortableRows } from '@/components/shared/admin/sortable-rows'
import { Button } from '@/components/ui/button'
import { useAppForm } from '@/components/ui/custom/form'
import { adminTestimonialsQuery, useTestimonialMutations } from '@/hooks/api/admin/catalog'
import { adminSettingsQuery } from '@/hooks/api/admin/settings'
import { withToast } from '@/hooks/use-crud-toast'
import { useEditingFront } from '@/hooks/use-editing-front'
import { testimonialSchema } from '@/lib/schemas/catalog'
import type { AdminTestimonial } from '@/hooks/api/admin/catalog'
import type { TestimonialInput } from '@/lib/schemas/catalog'

function TestimonialForm({ initial, isNew, onSubmit }: { initial: TestimonialInput; isNew: boolean; onSubmit: (v: TestimonialInput) => Promise<unknown> }) {
  const form = useAppForm({
    defaultValues: initial,
    validators: { onSubmit: testimonialSchema },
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
      <form.AppField name="quote">
        {(f) => <f.TextareaField label="Quote" rows={4} maxLength={320} description="Short quotes read best: two or three sentences." />}
      </form.AppField>
      <form.AppField name="name">{(f) => <f.TextField label="Name" maxLength={60} />}</form.AppField>
      <div className="grid gap-5 sm:grid-cols-2">
        <form.AppField name="role">{(f) => <f.TextField label="Role" maxLength={60} placeholder="e.g. Founder" hint="Optional" />}</form.AppField>
        <form.AppField name="company">{(f) => <f.TextField label="Company" maxLength={60} hint="Optional" />}</form.AppField>
      </div>
      <form.AppField name="avatar">{(f) => <f.ImageField label="Photo" folder="testimonials" aspect="square" description="Optional." />}</form.AppField>
      <form.AppField name="visible">{(f) => <f.SwitchField label="Show on website" />}</form.AppField>
      <form.AppForm>
        <form.SubmitButton className="w-fit">{isNew ? 'Add testimonial' : 'Save testimonial'}</form.SubmitButton>
      </form.AppForm>
    </form>
  )
}

/** Keyed by front, so an add or edit form left open never carries over to another front. */
export default function Testimonials() {
  const { slug } = useEditingFront()
  return <TestimonialList key={slug} />
}

function TestimonialList() {
  const { data: testimonials } = useSuspenseQuery(adminTestimonialsQuery())
  const { data: settings } = useSuspenseQuery(adminSettingsQuery())
  const m = useTestimonialMutations()
  const [editing, setEditing] = useState<AdminTestimonial | 'new' | null>(null)
  const isNew = editing === 'new'
  const front = useEditingFront()

  const addButton = (
    <Button onClick={() => setEditing('new')}>
      <Plus /> Add testimonial
    </Button>
  )

  const renderQuote = (t: AdminTestimonial) => (
    <>
      <p className="truncate font-medium">{t.name}</p>
      <p className="line-clamp-1 text-xs text-mute">“{t.quote}”</p>
    </>
  )

  return (
    <div className="max-w-3xl">
      <AdminPageHeader
        title="Testimonials"
        description={
          front.isMain
            ? 'Quotes on the homepage. Drag to choose which shows first.'
            : `Choose which quotes the ${front.name} front shows on its homepage, and which shows first.`
        }
        actions={front.isMain ? addButton : undefined}
      />

      {!settings.showTestimonials ? (
        <div className="mb-6 flex items-start gap-3 border border-cobalt/30 bg-cobalt-soft p-4 text-sm">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-cobalt" />
          <p>
            Testimonials are hidden on the website.{' '}
            <Link to="/admin/settings" hash="visibility" className="text-cobalt underline-offset-4 hover:underline">
              Change in Settings
            </Link>
          </p>
        </div>
      ) : !front.isMain && front.front?.overrides.showTestimonials === false ? (
        <div className="mb-6 flex items-start gap-3 border border-cobalt/30 bg-cobalt-soft p-4 text-sm">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-cobalt" />
          <p>
            Testimonials are hidden on {front.name}.{' '}
            <Link to="/admin/settings" className="text-cobalt underline-offset-4 hover:underline">
              Change in Settings
            </Link>
          </p>
        </div>
      ) : null}

      {front.isMain ? (
        <SortableRows
          items={testimonials}
          onReorder={(items) => m.reorder.mutate(items)}
          onEdit={setEditing}
          onDelete={(t) => void withToast(m.remove.mutateAsync({ data: { id: t.id } }), 'Testimonial deleted')}
          deleteCopy={(t) => ({ title: `Delete the quote from ${t.name}?`, description: 'This cannot be undone.' })}
          visibility={{
            isVisible: (t) => t.visible,
            onChange: (t, visible) => void withToast(m.setVisible.mutateAsync({ data: { id: t.id, visible } }), visible ? 'Testimonial shown' : 'Testimonial hidden'),
          }}
          renderMain={renderQuote}
          empty={<EmptyState icon={MessageSquareQuote} title="No testimonials yet" body="Add a quote from a client or colleague." action={addButton} />}
        />
      ) : (
        <FrontPlacementRows
          kind="testimonial"
          items={testimonials}
          noun="testimonials"
          isShownOnMain={(t) => t.visible}
          offOnMainLabel="Hidden on Main"
          onEdit={setEditing}
          renderMain={renderQuote}
        />
      )}

      <EditSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={isNew ? 'New testimonial' : 'Edit testimonial'}
        description={front.isMain ? undefined : 'Editing this changes it on every front.'}
      >
        {editing ? (
          <TestimonialForm
            key={isNew ? 'new' : editing.id}
            isNew={isNew}
            initial={
              isNew
                ? { quote: '', name: '', role: '', company: '', avatar: null, visible: true }
                : { quote: editing.quote, name: editing.name, role: editing.role, company: editing.company, avatar: editing.avatar, visible: editing.visible }
            }
            onSubmit={async (value) => {
              const done = await withToast(
                isNew ? m.create.mutateAsync({ data: value }) : m.update.mutateAsync({ data: { ...value, id: editing.id } }),
                isNew ? 'Testimonial added' : 'Testimonial saved',
              )
              if (done) setEditing(null)
            }}
          />
        ) : null}
      </EditSheet>
    </div>
  )
}

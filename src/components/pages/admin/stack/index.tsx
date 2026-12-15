import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Layers, Plus } from 'lucide-react'

import { EditSheet } from '@/components/shared/admin/edit-sheet'
import { FrontPlacementRows } from '@/components/shared/admin/front-placement-rows'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { EmptyState, SortableRows } from '@/components/shared/admin/sortable-rows'
import { Button } from '@/components/ui/button'
import { useAppForm } from '@/components/ui/custom/form'
import { adminStackQuery, useStackMutations } from '@/hooks/api/admin/catalog'
import { withToast } from '@/hooks/use-crud-toast'
import { useEditingFront } from '@/hooks/use-editing-front'
import { stackGroupSchema } from '@/lib/schemas/catalog'
import type { AdminStackGroup } from '@/hooks/api/admin/catalog'
import type { StackGroupInput } from '@/lib/schemas/catalog'

function StackGroupForm({ initial, isNew, onSubmit }: { initial: StackGroupInput; isNew: boolean; onSubmit: (v: StackGroupInput) => Promise<unknown> }) {
  const form = useAppForm({
    defaultValues: initial,
    validators: { onSubmit: stackGroupSchema },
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
      <form.AppField name="title">{(f) => <f.TextField label="Group name" maxLength={50} placeholder="e.g. Backend and APIs" />}</form.AppField>
      <form.AppField name="description">{(f) => <f.TextField label="One-line description" maxLength={140} hint="Optional" />}</form.AppField>
      <form.AppField name="items">{(f) => <f.TagsField label="Tools" max={24} description="Type a tool and press Enter. Commas also work." />}</form.AppField>
      <form.AppField name="visible">{(f) => <f.SwitchField label="Show on website" />}</form.AppField>
      <form.AppForm>
        <form.SubmitButton className="w-fit">{isNew ? 'Add group' : 'Save group'}</form.SubmitButton>
      </form.AppForm>
    </form>
  )
}

/** Keyed by front, so an add or edit form left open never carries over to another front. */
export default function StackPage() {
  const { slug } = useEditingFront()
  return <StackList key={slug} />
}

function StackList() {
  const { data: groups } = useSuspenseQuery(adminStackQuery())
  const m = useStackMutations()
  const [editing, setEditing] = useState<AdminStackGroup | 'new' | null>(null)
  const isNew = editing === 'new'
  const front = useEditingFront()

  const addButton = (
    <Button onClick={() => setEditing('new')}>
      <Plus /> Add group
    </Button>
  )

  const renderGroup = (g: AdminStackGroup) => (
    <>
      <p className="truncate font-medium">{g.title}</p>
      <p className="truncate text-xs text-mute">{g.items.join(', ')}</p>
    </>
  )

  return (
    <div className="max-w-3xl">
      <AdminPageHeader
        title="Stack"
        description={
          front.isMain
            ? 'Tool groups in the tools section on the About page. Its heading and introduction are edited under Content, About.'
            : `Choose which tool groups the ${front.name} front shows on its About page, and in what order.`
        }
        actions={front.isMain ? addButton : undefined}
      />

      {front.isMain ? (
        <SortableRows
          items={groups}
          onReorder={(rows) => m.reorder.mutate(rows)}
          onEdit={setEditing}
          onDelete={(g) => void withToast(m.remove.mutateAsync({ data: { id: g.id } }), 'Group deleted')}
          deleteCopy={(g) => ({ title: `Delete "${g.title}"?`, description: 'This cannot be undone.' })}
          visibility={{
            isVisible: (g) => g.visible,
            onChange: (g, visible) => void withToast(m.setVisible.mutateAsync({ data: { id: g.id, visible } }), visible ? 'Group shown' : 'Group hidden'),
          }}
          renderMain={renderGroup}
          empty={<EmptyState icon={Layers} title="No tool groups yet" body="Group the tools you work with, e.g. Frontend, Backend, Data." action={addButton} />}
        />
      ) : (
        <FrontPlacementRows
          kind="stack_group"
          items={groups}
          noun="tool groups"
          isShownOnMain={(g) => g.visible}
          offOnMainLabel="Hidden on Main"
          onEdit={setEditing}
          renderMain={renderGroup}
        />
      )}

      <EditSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={isNew ? 'New group' : 'Edit group'}
        description={front.isMain ? undefined : 'Editing this changes it on every front.'}
      >
        {editing ? (
          <StackGroupForm
            key={isNew ? 'new' : editing.id}
            isNew={isNew}
            initial={isNew ? { title: '', description: '', items: [], visible: true } : { title: editing.title, description: editing.description, items: editing.items, visible: editing.visible }}
            onSubmit={async (value) => {
              const done = await withToast(
                isNew ? m.create.mutateAsync({ data: value }) : m.update.mutateAsync({ data: { ...value, id: editing.id } }),
                isNew ? 'Group added' : 'Group saved',
              )
              if (done) setEditing(null)
            }}
          />
        ) : null}
      </EditSheet>
    </div>
  )
}

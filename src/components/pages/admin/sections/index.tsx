import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useStore } from '@tanstack/react-form'
import { toast } from 'sonner'

import { ResetToMain } from '@/components/pages/admin/content/front-section'
import { FormSection } from '@/components/shared/admin/form-section'
import { Button } from '@/components/ui/button'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { useAppForm } from '@/components/ui/custom/form'
import { Switch } from '@/components/ui/switch'
import { adminSectionsQuery, useResetSections, useUpdateSections } from '@/hooks/api/admin/sections'
import { adminSettingsQuery } from '@/hooks/api/admin/settings'
import { withToast } from '@/hooks/use-crud-toast'
import { useEditingFront } from '@/hooks/use-editing-front'
import { sectionVisibilitySchema } from '@/lib/schemas/sections'
import { HIDEABLE_SECTIONS, SECTION_GROUPS } from '@/lib/sections'
import { cn } from '@/lib/utils'
import type { SectionInfo } from '@/lib/sections'

function SectionRow({
  section,
  checked,
  disabled,
  note,
  onChange,
}: {
  section: SectionInfo
  checked: boolean
  disabled?: boolean
  note?: string
  onChange: (visible: boolean) => void
}) {
  const description = note ?? ('description' in section ? section.description : undefined)
  return (
    <div className={cn('flex items-center justify-between gap-6 px-4 py-3', disabled && 'opacity-60')}>
      <div className="min-w-0">
        <p className="text-sm font-medium">{section.label}</p>
        {description ? <p className="text-xs text-mute">{description}</p> : null}
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={`Show ${section.label}`} />
    </div>
  )
}

export default function Sections() {
  const { slug } = useEditingFront()
  // Keyed by front, so the form starts again from the chosen front's switches.
  return <SectionsForm key={slug} />
}

function SectionsForm() {
  const editing = useEditingFront()
  const { data } = useSuspenseQuery(adminSectionsQuery(editing.slug))
  const { data: settings } = useSuspenseQuery(adminSettingsQuery())
  const update = useUpdateSections(editing.slug)
  const reset = useResetSections(editing.slug)
  const [customising, setCustomising] = useState(false)
  // On a front that follows Main, the switches show Main's and are locked until "Customise".
  const locked = !editing.isMain && data.followsMain && !customising
  const frontHidesWriting = editing.front?.overrides.showWriting === false

  const form = useAppForm({
    defaultValues: { hidden: data.hidden, showTestimonials: data.showTestimonials },
    validators: { onSubmit: sectionVisibilitySchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await update.mutateAsync(value)
        formApi.reset(value)
        toast.success('Sections saved. The website updates within a minute.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not save')
      }
    },
  })
  const showTestimonials = useStore(form.store, (s) => s.values.showTestimonials)

  return (
    <div className="max-w-5xl">
      <AdminPageHeader
        title="Sections"
        description={
          editing.isMain
            ? 'Choose which sections appear on each page. Hiding a section keeps its content safe, and showing it again brings it back unchanged.'
            : `Choose which sections appear on each page of the ${editing.name} front. The front either uses Main's choices or its own.`
        }
      />
      {!editing.isMain ? (
        <div className="mb-8 flex flex-col gap-3 border border-line bg-paper-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          {data.followsMain && !customising ? (
            <>
              <p className="text-sm">
                <span className="font-medium">Same as Main.</span> <span className="text-mute">This front shows and hides the same sections as Main.</span>
              </p>
              <Button type="button" variant="outline" size="sm" className="w-fit shrink-0" onClick={() => setCustomising(true)}>
                Customise for this front
              </Button>
            </>
          ) : data.followsMain ? (
            <>
              <p className="text-sm text-mute">Starting from Main&apos;s choices. Nothing changes on {editing.name} until you save.</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-fit shrink-0 text-mute"
                onClick={() => {
                  form.reset()
                  setCustomising(false)
                }}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-cobalt">Customised for {editing.name}</p>
              <ResetToMain
                title="Reset sections to Main?"
                description="This front's own choices are deleted, and it shows and hides the same sections as Main again."
                onConfirm={() => void withToast(reset.mutateAsync(), 'Reset. This front now follows Main.')}
              />
            </>
          )}
        </div>
      ) : null}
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
        <form.Field name="hidden">
          {(field) =>
            SECTION_GROUPS.map((group) => (
              <FormSection key={group.title} title={group.title} description={group.description}>
                <div className="divide-y divide-line border border-line bg-paper-2">
                  {group.sections.map((section: SectionInfo) => {
                    if (section.key === 'home.testimonials') {
                      // On a front, testimonials follow Main's switch and the front's own "hide" in Settings.
                      return (
                        <SectionRow
                          key={section.key}
                          section={section}
                          checked={showTestimonials}
                          disabled={!editing.isMain}
                          note={editing.isMain ? undefined : 'Set in Settings: "Hide testimonials on this front" (or Main\'s switch).'}
                          onChange={(visible) => form.setFieldValue('showTestimonials', visible)}
                        />
                      )
                    }
                    const writingOff = section.key === 'home.writing' && (!settings.showWriting || (!editing.isMain && frontHidesWriting))
                    return (
                      <SectionRow
                        key={section.key}
                        section={section}
                        checked={!writingOff && !field.state.value.includes(section.key)}
                        disabled={writingOff || locked}
                        note={
                          writingOff
                            ? settings.showWriting
                              ? 'Writing is hidden on this front in Settings.'
                              : 'Writing is switched off in Settings, On the website.'
                            : undefined
                        }
                        onChange={(visible) => {
                          const hidden = new Set(field.state.value)
                          if (visible) hidden.delete(section.key)
                          else hidden.add(section.key)
                          field.handleChange(HIDEABLE_SECTIONS.filter((key) => hidden.has(key)))
                        }}
                      />
                    )
                  })}
                </div>
              </FormSection>
            ))
          }
        </form.Field>
        {/* Registered so the switch above counts as an unsaved change. */}
        <form.Field name="showTestimonials">{() => null}</form.Field>
        <form.AppForm>
          <form.SaveBar label="Save sections" />
        </form.AppForm>
      </form>
    </div>
  )
}

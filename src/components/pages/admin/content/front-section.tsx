import { useState } from 'react'
import { RotateCcw } from 'lucide-react'

import { ConfirmDelete } from '@/components/shared/admin/confirm-delete'
import { Button } from '@/components/ui/button'
import { useResetContent } from '@/hooks/api/admin/content'
import { useEditingFront } from '@/hooks/use-editing-front'
import { withToast } from '@/hooks/use-crud-toast'
import type { ContentKey } from '@/lib/schemas/content'

export const SECTION_TITLES: Record<ContentKey, string> = {
  'home.hero': 'Hero',
  'home.intro': 'Introduction',
  'home.capabilities': 'Capabilities',
  'home.cta': 'Closing call to action',
  'about.main': 'About page',
  'contact.main': 'Contact page',
  'work.header': 'Work page header',
  'writing.header': 'Writing page header',
}

/** First piece of text in a section, as a reminder of what Main says. */
function firstText(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  for (const v of Object.values(value)) if (typeof v === 'string' && v.trim()) return v.trim()
  return ''
}

/** "Reset to Main" with a confirm: deletes the front's own copy of a section. */
export function ResetToMain({ title, description, onConfirm }: { title: string; description: string; onConfirm: () => void }) {
  return (
    <ConfirmDelete
      title={title}
      description={description}
      confirmLabel="Reset to Main"
      onConfirm={onConfirm}
      trigger={
        <Button type="button" variant="ghost" size="sm" className="text-mute hover:text-ink">
          <RotateCcw /> Reset to Main
        </Button>
      }
    />
  )
}

function Strip({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border border-b-0 border-line bg-paper px-4 py-2 text-sm">{children}</div>
}

/**
 * One page section on a front. A section either follows Main ("Same as Main")
 * or is customised for the front as a whole (never field by field).
 * "Customise for this front" opens the editor with Main's current wording;
 * nothing is stored until it is saved.
 */
export function FrontSection<T>({
  contentKey,
  main,
  own,
  children,
}: {
  contentKey: ContentKey
  main: T
  own: T | undefined
  children: (value: T) => React.ReactNode
}) {
  const { slug, name } = useEditingFront()
  const reset = useResetContent(slug)
  const [customising, setCustomising] = useState(false)
  const title = SECTION_TITLES[contentKey]

  if (own !== undefined) {
    return (
      <div>
        <Strip>
          <span className="text-cobalt">Customised for {name}</span>
          <ResetToMain
            title={`Reset "${title}" to Main?`}
            description={`This front's own wording for this section is deleted, and the section shows Main's wording again. This cannot be undone.`}
            onConfirm={() => {
              setCustomising(false)
              void withToast(reset.mutateAsync(contentKey), 'Reset. This section now follows Main.')
            }}
          />
        </Strip>
        {children(own)}
      </div>
    )
  }

  if (customising) {
    return (
      <div>
        <Strip>
          <span className="text-mute">Starting from Main&apos;s wording. Nothing changes on {name} until you save.</span>
          <Button type="button" variant="ghost" size="sm" className="text-mute hover:text-ink" onClick={() => setCustomising(false)}>
            Cancel
          </Button>
        </Strip>
        {children(main)}
      </div>
    )
  }

  const excerpt = firstText(main)
  return (
    <div className="flex flex-col gap-4 border border-line bg-paper-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1 text-sm text-mute">Same as Main.</p>
        {excerpt ? <p className="mt-1 truncate text-sm text-ink-2">&ldquo;{excerpt}&rdquo;</p> : null}
      </div>
      <Button type="button" variant="outline" size="sm" className="w-fit shrink-0" onClick={() => setCustomising(true)}>
        Customise for this front
      </Button>
    </div>
  )
}

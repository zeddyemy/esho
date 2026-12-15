import { useNavigate } from '@tanstack/react-router'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useEditingFront } from '@/hooks/use-editing-front'

/**
 * "Editing: Main / SWE / ...". The choice lives in the address (`?front=`),
 * so a reload or a shared admin link keeps it. Hidden until a front exists.
 */
export function FrontSwitcher() {
  const { slug, fronts } = useEditingFront()
  const navigate = useNavigate()
  if (fronts.length < 2) return null

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="hidden text-mute sm:inline">Editing</span>
      <Select
        value={slug}
        onValueChange={(next) =>
          void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, front: next === 'main' ? undefined : next }) })
        }
      >
        <SelectTrigger size="sm" aria-label="Front you are editing" className="h-8 max-w-44 border-line-strong bg-paper-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="end">
          {fronts.map((f) => (
            <SelectItem key={f.slug} value={f.slug}>
              {f.name}
              {!f.isMain && !f.enabled ? <span className="text-xs text-mute"> (off)</span> : null}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

/** A bar in the front's accent colour across the top of the admin, so it is hard to edit the wrong front. */
export function EditingBar() {
  const { isMain, name, front, accent } = useEditingFront()
  if (isMain) return null
  return (
    <div role="status" className="px-4 py-2 text-sm lg:px-6" style={{ background: accent.light, color: accent.lightInk }}>
      <strong className="font-semibold">Editing the {name} front.</strong>{' '}
      <span className="opacity-90">
        Changes here show on {front?.host ?? 'this front'} only. Choose Main under Editing to change the main site.
      </span>
    </div>
  )
}

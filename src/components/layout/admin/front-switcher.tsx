import { useNavigate, useRouterState } from '@tanstack/react-router'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FRONT_SCREENS, SHARED_SCREENS } from '@/constants/admin-navigation'
import { useEditingFront } from '@/hooks/use-editing-front'

/**
 * "Editing: Main / SWE / ...". The choice lives in the address (`?front=`),
 * so a reload or a shared admin link keeps it. Hidden until a front exists.
 */
export function FrontSwitcher() {
  const { slug, fronts, problem } = useEditingFront()
  const navigate = useNavigate()
  if (fronts.length < 2) return null

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="hidden text-mute sm:inline">Editing</span>
      <Select
        // Nothing is chosen while the front in the address cannot be opened.
        value={problem ? '' : slug}
        onValueChange={(next) =>
          void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, front: next === 'main' ? undefined : next }) })
        }
      >
        <SelectTrigger size="sm" aria-label="Front you are editing" className="h-8 max-w-44 border-line-strong bg-paper-2">
          <SelectValue placeholder="Choose a front" />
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

/** What a change on the current admin screen affects: this front only, every front, or neither. */
function useScreenScope(): 'front' | 'shared' | 'other' {
  const pathname = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, '') })
  const within = (paths: ReadonlyArray<string>) => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  return within(FRONT_SCREENS) ? 'front' : within(SHARED_SCREENS) ? 'shared' : 'other'
}

/**
 * A bar in the front's accent colour across the top of the admin, so it is
 * hard to edit the wrong front. It only promises "this front only" on the
 * screens where that is true; on a screen every front shares it says so.
 */
export function EditingBar() {
  const { isMain, name, front, accent } = useEditingFront()
  const scope = useScreenScope()
  if (isMain) return null
  return (
    <div role="status" className="px-4 py-2 text-sm lg:px-6" style={{ background: accent.light, color: accent.lightInk }}>
      <strong className="font-semibold">Editing the {name} front.</strong>{' '}
      <span className="opacity-90">
        {scope === 'front'
          ? `Changes here show on ${front?.host ?? 'this front'} only. Choose Main under Editing to change the main site.`
          : scope === 'shared'
            ? 'This screen is shared: changes here show on Main and on every front.'
            : 'Choose Main under Editing to go back to the main site.'}
      </span>
    </div>
  )
}

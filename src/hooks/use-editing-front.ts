import { useQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'

import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { mainSettingsQuery } from '@/hooks/api/site'
import { ACCENTS } from '@/lib/appearance'
import type { AdminFront } from '@/server/functions/admin/fronts'

/**
 * The front chosen in "Editing" at the top of the admin (`?front=`). Main
 * unless a known front is chosen. `front` is that front's row once the list
 * has loaded; `accent` is its colour (its own, else Main's).
 */
export function useEditingFront() {
  const { front: slug, frontName, frontProblem } = useRouteContext({ from: '/admin/_dashboard' })
  const { data: fronts } = useQuery(adminFrontsQuery())
  const { data: settings } = useQuery(mainSettingsQuery())
  const front: AdminFront | undefined = fronts?.find((f) => f.slug === slug)
  const accentKey = front?.overrides.appearance?.accent ?? settings?.appearance.accent ?? 'cobalt'
  return {
    slug,
    name: frontName,
    isMain: slug === 'main',
    front,
    fronts: fronts ?? [],
    /** Set while the front in the address could not be opened; no editor is shown then. */
    problem: frontProblem,
    accent: ACCENTS[accentKey],
  }
}

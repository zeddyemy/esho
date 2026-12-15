import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { QueryKey } from '@tanstack/react-query'

import { getFrontPlacements, resetFrontPlacements, saveFrontPlacements } from '@/server/functions/admin/placements'
import { applyPlacementChoices } from '@/lib/front-placement'
import type { Placement, PlacementChoice, PlacementKind } from '@/lib/front-placement'

const placementsKey = (front: string, kind: PlacementKind) => ['admin', 'placements', front, kind]

/** Public queries that show each kind, refreshed after a change. */
const PUBLIC_KEYS: Record<PlacementKind, Array<QueryKey>> = {
  project: [['projects'], ['project']],
  experience: [['experiences']],
  stack_group: [['stack-groups']],
  testimonial: [['testimonials']],
}

/** A front's choices for one kind of library item. Never used for Main. */
export const adminPlacementsQuery = (front: string, kind: PlacementKind) =>
  queryOptions({ queryKey: placementsKey(front, kind), queryFn: () => getFrontPlacements({ data: { front, kind } }) })

export function usePlacementMutations(front: string, kind: PlacementKind) {
  const queryClient = useQueryClient()
  const queryKey = placementsKey(front, kind)
  const invalidate = () => Promise.all([queryKey, ...PUBLIC_KEYS[kind]].map((key) => queryClient.invalidateQueries({ queryKey: key })))
  return {
    // Shown at once (drag and switches feel instant), put back if the save fails.
    save: useMutation({
      mutationFn: (choices: Array<PlacementChoice>) => saveFrontPlacements({ data: { front, kind, choices } }),
      onMutate: async (choices) => {
        await queryClient.cancelQueries({ queryKey })
        const previous = queryClient.getQueryData<Array<Placement>>(queryKey)
        queryClient.setQueryData<Array<Placement>>(queryKey, (rows) => applyPlacementChoices(rows ?? [], kind, choices))
        return { previous }
      },
      onError: (_err, _choices, ctx) => {
        if (ctx?.previous) queryClient.setQueryData(queryKey, ctx.previous)
      },
      onSettled: invalidate,
    }),
    reset: useMutation({ mutationFn: () => resetFrontPlacements({ data: { front, kind } }), onSettled: invalidate }),
  }
}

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
  // Saves and resets for one list are sent one after another, in the order they were
  // made, so an earlier request can never land after (and undo) a later one.
  const mutationKey = ['admin', 'placements', 'save', front, kind]
  const scope = { id: mutationKey.join(':') }
  // Re-read only after the last queued change: a re-read in between would briefly
  // show the list without the changes still waiting to be sent.
  const settle = () => {
    if (queryClient.isMutating({ mutationKey }) > 1) return
    return Promise.all([queryKey, ...PUBLIC_KEYS[kind]].map((key) => queryClient.invalidateQueries({ queryKey: key })))
  }
  // With later changes still queued, their view of the list stays; the re-read after the last one corrects it.
  const rollback = (_err: Error, _variables: unknown, ctx: { previous?: Array<Placement> } | undefined) => {
    if (ctx?.previous && queryClient.isMutating({ mutationKey }) <= 1) queryClient.setQueryData(queryKey, ctx.previous)
  }
  return {
    // Shown at once (drag and switches feel instant), put back if the save fails.
    save: useMutation({
      mutationKey,
      scope,
      mutationFn: (choices: Array<PlacementChoice>) => saveFrontPlacements({ data: { front, kind, choices } }),
      onMutate: async (choices) => {
        await queryClient.cancelQueries({ queryKey })
        const previous = queryClient.getQueryData<Array<Placement>>(queryKey)
        queryClient.setQueryData<Array<Placement>>(queryKey, (rows) => applyPlacementChoices(rows ?? [], kind, choices))
        return { previous }
      },
      onError: rollback,
      onSettled: settle,
    }),
    // Emptied at once too: a change made right after a reset must start from "same as Main",
    // not from the choices that are being forgotten.
    reset: useMutation({
      mutationKey,
      scope,
      mutationFn: () => resetFrontPlacements({ data: { front, kind } }),
      onMutate: async () => {
        await queryClient.cancelQueries({ queryKey })
        const previous = queryClient.getQueryData<Array<Placement>>(queryKey)
        queryClient.setQueryData<Array<Placement>>(queryKey, [])
        return { previous }
      },
      onError: rollback,
      onSettled: settle,
    }),
  }
}

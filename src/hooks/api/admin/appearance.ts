import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getAppearance, resetFrontAppearance, updateAppearance, updateFrontAppearance } from '@/server/functions/admin/appearance'
import type { Appearance } from '@/lib/appearance'

export const adminAppearanceQuery = () =>
  queryOptions({ queryKey: ['admin', 'appearance'], queryFn: () => getAppearance() })

export function useUpdateAppearance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Appearance) => updateAppearance({ data }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'appearance'] }),
        queryClient.invalidateQueries({ queryKey: ['settings'] }),
      ]),
  })
}

/** Saves a front's appearance; only values that differ from Main's are kept. */
export function useUpdateFrontAppearance(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Appearance) => updateFrontAppearance({ data: { front, values } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'fronts'] }),
  })
}

/**
 * "Reset to Main" for a front's appearance. Resolves with Main's appearance
 * as it is now, read again after the reset, for the form to show.
 */
export function useResetFrontAppearance(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await resetFrontAppearance({ data: { front } })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'fronts'] })
      return queryClient.fetchQuery({ ...adminAppearanceQuery(), staleTime: 0 })
    },
  })
}

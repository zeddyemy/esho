import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getAppearance, updateAppearance, updateFrontAppearance } from '@/server/functions/admin/appearance'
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

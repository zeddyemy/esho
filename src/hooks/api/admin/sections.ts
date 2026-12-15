import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getSectionVisibility, resetSectionVisibility, updateSectionVisibility } from '@/server/functions/admin/sections'
import { MAIN_FRONT } from '@/lib/front-merge'
import type { SectionVisibilityInput } from '@/lib/schemas/sections'

export const adminSectionsQuery = (front: string = MAIN_FRONT) =>
  queryOptions({
    // Main keeps its original key.
    queryKey: front === MAIN_FRONT ? ['admin', 'sections'] : ['admin', 'sections', front],
    queryFn: () => getSectionVisibility({ data: { front } }),
  })

export function useUpdateSections(front: string = MAIN_FRONT) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SectionVisibilityInput) => updateSectionVisibility({ data: { ...data, front } }),
    // Touches public pages and the Settings testimonials switch.
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

export function useResetSections(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => resetSectionVisibility({ data: { front } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'sections'] }),
  })
}

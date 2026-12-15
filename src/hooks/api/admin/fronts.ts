import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { createFront, deleteFront, listFronts, startFrontPreview, updateFront } from '@/server/functions/admin/fronts'
import type { CreateFrontInput, UpdateFrontInput } from '@/lib/schemas/fronts'

export const adminFrontsQuery = () => queryOptions({ queryKey: ['admin', 'fronts'], queryFn: () => listFronts() })

export function useFrontMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'fronts'] })
  return {
    create: useMutation({ mutationFn: (data: CreateFrontInput) => createFront({ data }), onSuccess: invalidate }),
    update: useMutation({ mutationFn: (data: UpdateFrontInput) => updateFront({ data }), onSuccess: invalidate }),
    remove: useMutation({
      mutationFn: (slug: string) => deleteFront({ data: { slug } }),
      // Its sections and enquiry tags change too.
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
    }),
    preview: useMutation({ mutationFn: (slug: string) => startFrontPreview({ data: { slug } }) }),
  }
}

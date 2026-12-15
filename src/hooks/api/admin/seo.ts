import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getAdminSeo, updateFrontSeo, updateSeo } from '@/server/functions/admin/seo'
import type { FrontSeoInput } from '@/lib/front-admin'
import type { SeoSettingsInput } from '@/lib/schemas/seo'

export const adminSeoQuery = () => queryOptions({ queryKey: ['admin', 'seo'], queryFn: () => getAdminSeo() })

export function useUpdateSeo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SeoSettingsInput) => updateSeo({ data }),
    // Titles, descriptions and share images appear on every public page.
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

/** A front's title, description and share image. */
export function useUpdateFrontSeo(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: FrontSeoInput) => updateFrontSeo({ data: { front, values } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'fronts'] }),
  })
}

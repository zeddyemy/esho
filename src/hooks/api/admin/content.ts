import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getAdminContent, getFrontContent, resetContent, updateContent } from '@/server/functions/admin/content'
import type { ContentKey, UpdateContentInput } from '@/lib/schemas/content'

export const adminContentQuery = () =>
  queryOptions({ queryKey: ['admin', 'content'], queryFn: () => getAdminContent() })

/** A front's own sections plus Main's (never used for Main). */
export const adminFrontContentQuery = (front: string) =>
  queryOptions({ queryKey: ['admin', 'content', 'front', front], queryFn: () => getFrontContent({ data: { front } }) })

export function useUpdateContent(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateContentInput) => updateContent({ data: { ...data, front } }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'content'] }),
        queryClient.invalidateQueries({ queryKey: ['content'] }),
      ]),
  })
}

export function useResetContent(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (key: ContentKey) => resetContent({ data: { front, key } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'content'] }),
  })
}

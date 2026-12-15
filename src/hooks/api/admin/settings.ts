import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { getAdminSettings, updateFrontSettings, updateSettings } from '@/server/functions/admin/settings'
import type { FrontPresentationInput } from '@/lib/front-admin'
import type { SettingsInput } from '@/lib/schemas/settings'

export const adminSettingsQuery = () =>
  queryOptions({ queryKey: ['admin', 'settings'], queryFn: () => getAdminSettings() })

export function useUpdateSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SettingsInput) => updateSettings({ data }),
    // Settings touch every public page (brand, footer, visibility switches).
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

/** "How this front presents you". The fronts list carries each front's overrides. */
export function useUpdateFrontSettings(front: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: FrontPresentationInput) => updateFrontSettings({ data: { front, values } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })
}

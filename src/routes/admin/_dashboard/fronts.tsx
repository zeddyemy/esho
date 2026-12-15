import { createFileRoute } from '@tanstack/react-router'

import Fronts from '@/components/pages/admin/fronts'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/fronts')({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminFrontsQuery()),
  head: ({ match }) => adminHead('Fronts', match.context),
  component: Fronts,
})

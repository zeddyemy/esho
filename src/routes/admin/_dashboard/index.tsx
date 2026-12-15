import { createFileRoute } from '@tanstack/react-router'

import Dashboard from '@/components/pages/admin/dashboard'
import { dashboardQuery } from '@/hooks/api/admin/dashboard'
import { mainSettingsQuery } from '@/hooks/api/site'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(dashboardQuery()), queryClient.ensureQueryData(mainSettingsQuery())]),
  head: ({ match }) => adminHead('Dashboard', match.context),
  component: Dashboard,
})

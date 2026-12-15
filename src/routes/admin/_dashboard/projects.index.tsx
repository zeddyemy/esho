import { createFileRoute } from '@tanstack/react-router'

import Projects from '@/components/pages/admin/projects'
import { adminProjectsQuery } from '@/hooks/api/admin/catalog'
import { adminPlacementsQuery } from '@/hooks/api/admin/placements'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/projects/')({
  loaderDeps: ({ search }) => ({ front: search.front }),
  loader: ({ context: { queryClient, front } }) =>
    front === 'main'
      ? queryClient.ensureQueryData(adminProjectsQuery())
      : Promise.all([queryClient.ensureQueryData(adminProjectsQuery()), queryClient.ensureQueryData(adminPlacementsQuery(front, 'project'))]),
  head: ({ match }) => adminHead('Projects', match.context),
  component: Projects,
})

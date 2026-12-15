import { createFileRoute } from '@tanstack/react-router'

import StackPage from '@/components/pages/admin/stack'
import { adminStackQuery } from '@/hooks/api/admin/catalog'
import { adminPlacementsQuery } from '@/hooks/api/admin/placements'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/stack')({
  loaderDeps: ({ search }) => ({ front: search.front }),
  loader: ({ context: { queryClient, front } }) =>
    front === 'main'
      ? queryClient.ensureQueryData(adminStackQuery())
      : Promise.all([queryClient.ensureQueryData(adminStackQuery()), queryClient.ensureQueryData(adminPlacementsQuery(front, 'stack_group'))]),
  head: ({ match }) => adminHead('Stack', match.context),
  component: StackPage,
})

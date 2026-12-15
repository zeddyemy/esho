import { createFileRoute } from '@tanstack/react-router'

import ExperiencePage from '@/components/pages/admin/experience'
import { adminExperiencesQuery } from '@/hooks/api/admin/catalog'
import { adminPlacementsQuery } from '@/hooks/api/admin/placements'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/experience')({
  loaderDeps: ({ search }) => ({ front: search.front }),
  loader: ({ context: { queryClient, front } }) =>
    front === 'main'
      ? queryClient.ensureQueryData(adminExperiencesQuery())
      : Promise.all([queryClient.ensureQueryData(adminExperiencesQuery()), queryClient.ensureQueryData(adminPlacementsQuery(front, 'experience'))]),
  head: ({ match }) => adminHead('Experience', match.context),
  component: ExperiencePage,
})

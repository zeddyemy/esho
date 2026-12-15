import { createFileRoute } from '@tanstack/react-router'

import Testimonials from '@/components/pages/admin/testimonials'
import { adminTestimonialsQuery } from '@/hooks/api/admin/catalog'
import { adminPlacementsQuery } from '@/hooks/api/admin/placements'
import { adminSettingsQuery } from '@/hooks/api/admin/settings'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/testimonials')({
  loaderDeps: ({ search }) => ({ front: search.front }),
  loader: ({ context: { queryClient, front } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminTestimonialsQuery()),
      queryClient.ensureQueryData(adminSettingsQuery()),
      front === 'main' ? null : queryClient.ensureQueryData(adminPlacementsQuery(front, 'testimonial')),
    ]),
  head: ({ match }) => adminHead('Testimonials', match.context),
  component: Testimonials,
})

import { createFileRoute } from '@tanstack/react-router'

import Sections from '@/components/pages/admin/sections'
import { adminSectionsQuery } from '@/hooks/api/admin/sections'
import { adminSettingsQuery } from '@/hooks/api/admin/settings'
import { adminHead } from '@/lib/admin-route'

export const Route = createFileRoute('/admin/_dashboard/sections')({
  loaderDeps: ({ search }) => ({ front: search.front }),
  loader: ({ context: { queryClient, front } }) =>
    Promise.all([queryClient.ensureQueryData(adminSectionsQuery(front)), queryClient.ensureQueryData(adminSettingsQuery())]),
  head: ({ match }) => adminHead('Sections', match.context),
  component: Sections,
})

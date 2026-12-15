import { Outlet, createFileRoute, redirect, retainSearchParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import type { SearchSchemaInput } from '@tanstack/react-router'

import AdminLayout from '@/components/layout/admin'
import { adminSessionQuery } from '@/hooks/api/admin/auth'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { dashboardQuery } from '@/hooks/api/admin/dashboard'
import { mainSettingsQuery } from '@/hooks/api/site'
import { adminHead, adminHeaders } from '@/lib/admin-route'
import { optionalString } from '@/lib/search'

/**
 * Guarded admin shell. The guard improves UX (no flash of admin UI when signed
 * out); every admin server function independently re-checks the session.
 *
 * `?front=<slug>` chooses the front being edited and is kept on every admin
 * link. Missing or unknown means Main.
 */
export const Route = createFileRoute('/admin/_dashboard')({
  validateSearch: (search: { front?: string } & SearchSchemaInput): { front?: string } => {
    const front = optionalString(search.front, 40)
    return front ? { front } : {}
  },
  search: { middlewares: [retainSearchParams(['front'])] },
  beforeLoad: async ({ context, location, search }) => {
    const session = await context.queryClient.fetchQuery(adminSessionQuery())
    if (!session) {
      throw redirect({ to: '/admin/login', search: { redirect: location.href } })
    }
    // Only needed off Main: Main's screens never wait on (or fail with) the fronts list.
    const fronts = search.front && search.front !== 'main' ? await context.queryClient.ensureQueryData(adminFrontsQuery()).catch(() => []) : []
    const front = fronts.find((f) => f.slug === search.front && !f.isMain)
    return { admin: session, front: front?.slug ?? 'main', frontName: front?.name ?? 'Main' }
  },
  head: () => adminHead('Admin'),
  headers: adminHeaders,
  component: DashboardShell,
})

function DashboardShell() {
  const { admin } = Route.useRouteContext()
  const { data: settings } = useQuery(mainSettingsQuery())
  // Badge counts load in the background; the shell never waits on them.
  const { data: dashboard } = useQuery(dashboardQuery())
  return (
    <AdminLayout brand={settings?.brandName ?? 'Esho'} email={admin.email} badges={{ newInquiries: dashboard?.counts.newInquiries ?? 0 }}>
      <Outlet />
    </AdminLayout>
  )
}

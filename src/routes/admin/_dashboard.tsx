import { Outlet, createFileRoute, redirect, retainSearchParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import type { SearchSchemaInput } from '@tanstack/react-router'

import AdminLayout from '@/components/layout/admin'
import { FrontUnavailable } from '@/components/layout/admin/front-unavailable'
import { adminSessionQuery } from '@/hooks/api/admin/auth'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { dashboardQuery } from '@/hooks/api/admin/dashboard'
import { mainSettingsQuery } from '@/hooks/api/site'
import { adminHead, adminHeaders } from '@/lib/admin-route'
import { optionalString } from '@/lib/search'
import type { FrontProblem } from '@/components/layout/admin/front-unavailable'
import type { AdminFront } from '@/server/functions/admin/fronts'

/**
 * Guarded admin shell. The guard improves UX (no flash of admin UI when signed
 * out); every admin server function independently re-checks the session.
 *
 * `?front=<slug>` chooses the front being edited and is kept on every admin
 * link. Missing means Main. A front that is unknown or cannot be loaded shows
 * a notice in place of the editors (`frontProblem`).
 */
export const Route = createFileRoute('/admin/_dashboard')({
  validateSearch: (search: { front?: unknown } & SearchSchemaInput): { front?: string } => {
    // A hand-typed "?front=false" or "?front=null" arrives as a boolean or null,
    // not text. Both are possible short names, so they are read as written:
    // dropping them here would open Main when a front was asked for.
    const raw = search.front
    const front = optionalString(typeof raw === 'string' ? raw : raw === undefined ? undefined : String(raw), 40)
    return front ? { front } : {}
  },
  search: { middlewares: [retainSearchParams(['front'])] },
  beforeLoad: async ({ context, location, search }) => {
    const session = await context.queryClient.fetchQuery(adminSessionQuery())
    if (!session) {
      throw redirect({ to: '/admin/login', search: { redirect: location.href } })
    }
    const main = { admin: session, front: 'main', frontName: 'Main', frontProblem: null as FrontProblem | null }
    const wanted = search.front && search.front !== 'main' ? search.front : null
    // Only needed off Main: Main's screens never wait on (or fail with) the fronts list.
    if (!wanted) return main
    // A front that cannot be opened never falls back to Main's editors: the
    // owner asked for that front, so a save there would change the wrong site.
    try {
      const find = (fronts: Array<AdminFront>) => fronts.find((f) => f.slug === wanted && !f.isMain)
      const front =
        find(await context.queryClient.ensureQueryData(adminFrontsQuery())) ??
        // The remembered list may be older than a front made in another tab.
        find(await context.queryClient.fetchQuery({ ...adminFrontsQuery(), staleTime: 0 }))
      if (!front) return { ...main, frontProblem: { slug: wanted, reason: 'missing' } satisfies FrontProblem }
      return { ...main, front: front.slug, frontName: front.name }
    } catch {
      return { ...main, frontProblem: { slug: wanted, reason: 'unavailable' } satisfies FrontProblem }
    }
  },
  head: () => adminHead('Admin'),
  headers: adminHeaders,
  component: DashboardShell,
})

function DashboardShell() {
  const { admin, frontProblem } = Route.useRouteContext()
  const { data: settings } = useQuery(mainSettingsQuery())
  // Badge counts load in the background; the shell never waits on them.
  const { data: dashboard } = useQuery(dashboardQuery())
  return (
    <AdminLayout brand={settings?.brandName ?? 'Esho'} email={admin.email} badges={{ newInquiries: dashboard?.counts.newInquiries ?? 0 }}>
      {frontProblem ? <FrontUnavailable problem={frontProblem} /> : <Outlet />}
    </AdminLayout>
  )
}

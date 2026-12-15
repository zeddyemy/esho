import { Outlet, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'

import PrimaryLayout from '@/components/layout/primary'
import { settingsQuery } from '@/hooks/api/site'
import { ROBOTS_NOINDEX, pageCacheControl } from '@/lib/seo-front'

// Google Search Console ownership set at build time (optional; the admin field and DNS also work).
const GOOGLE_VERIFICATION = import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined

export const Route = createFileRoute('/_primary')({
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery()),
  // Site-wide identity signals: rel="me" ties the social profiles to this site,
  // and the verification codes prove ownership to Google and Bing. The codes
  // belong to Main's address only. A hidden front gets noindex here too, so
  // pages without their own seo() (the 404) are covered; a page's own robots
  // tag replaces this one.
  head: ({ loaderData: settings }) => {
    if (!settings) return {}
    const { googleVerification, bingVerification } = settings.seo
    const { isMain, indexable } = settings.front
    return {
      meta: [
        ...(isMain && GOOGLE_VERIFICATION ? [{ name: 'google-site-verification', content: GOOGLE_VERIFICATION }] : []),
        ...(isMain && googleVerification ? [{ name: 'google-site-verification', content: googleVerification }] : []),
        ...(isMain && bingVerification ? [{ name: 'msvalidate.01', content: bingVerification }] : []),
        ...(indexable ? [] : [{ name: 'robots', content: ROBOTS_NOINDEX }]),
      ],
      links: [...new Set([...Object.values(settings.socials), ...settings.seo.profiles])]
        .filter((href): href is string => Boolean(href))
        .map((href) => ({ rel: 'me', href })),
    }
  },
  // Public pages are CDN-cacheable; admin edits show up within about a minute.
  // A front's pages are not served stale for long, so switching it off shows quickly.
  // No settings means the load failed (database or front lookup), and a preview
  // is for the owner only: neither page is ever kept.
  headers: ({ loaderData }) => ({ 'Cache-Control': pageCacheControl(loaderData?.front) }),
  component: PrimaryRoute,
})

function PrimaryRoute() {
  const { data: settings } = useSuspenseQuery(settingsQuery())
  return (
    <PrimaryLayout settings={settings}>
      <Outlet />
    </PrimaryLayout>
  )
}

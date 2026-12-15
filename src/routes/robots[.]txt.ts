import { createFileRoute } from '@tanstack/react-router'

import { SITE_URL } from '@/lib/seo'
import { robotsTxt } from '@/lib/seo-front'
import { resolveFront } from '@/server/front'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async () => {
        const { info: front } = await resolveFront()
        return new Response(robotsTxt(front, SITE_URL), {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=0, s-maxage=86400',
          },
        })
      },
    },
  },
})

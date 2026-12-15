import { createFileRoute } from '@tanstack/react-router'

import { serveResume } from '@/server/resume'

/**
 * Stable link to the latest uploaded résumé, so shared URLs never go stale.
 * Each front's address serves that front's résumé (or Main's if it has none).
 * The PDF is streamed from this origin (not redirected to *.supabase.co),
 * because some networks block Supabase's domain.
 */
export const Route = createFileRoute('/resume')({
  server: {
    handlers: {
      GET: ({ request }) => serveResume(request),
      HEAD: ({ request }) => serveResume(request),
    },
  },
})

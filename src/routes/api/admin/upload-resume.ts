import { createFileRoute } from '@tanstack/react-router'

import { receiveResumeUpload } from '@/server/resume'

/** Admin-only same-origin résumé upload (PDFs up to 4 MB). Auth is checked in the handler. */
export const Route = createFileRoute('/api/admin/upload-resume')({
  server: {
    handlers: {
      POST: ({ request }) => receiveResumeUpload(request),
    },
  },
})

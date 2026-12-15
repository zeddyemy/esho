import { useState } from 'react'

import { endFrontPreview } from '@/server/functions/preview'

/**
 * Shown only while the signed-in owner previews a front (never rendered for
 * visitors: the server sets `front.preview` only after checking the session).
 */
export function PreviewBar({ name }: { name: string }) {
  const [leaving, setLeaving] = useState(false)
  const exit = async () => {
    setLeaving(true)
    try {
      await endFrontPreview()
    } finally {
      // Reload without "?preview=", now showing the site as visitors see it.
      window.location.replace(window.location.pathname)
    }
  }
  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[90] flex max-w-[calc(100vw-6rem)] flex-wrap items-center gap-x-3 gap-y-1 bg-ink px-4 py-2.5 text-sm text-paper shadow-lg"
    >
      <span>
        Previewing <strong className="font-semibold">{name}</strong>. Only you can see this.
      </span>
      <button type="button" onClick={() => void exit()} disabled={leaving} className="underline underline-offset-4 hover:no-underline disabled:opacity-60">
        {leaving ? 'Leaving' : 'Exit preview'}
      </button>
    </div>
  )
}

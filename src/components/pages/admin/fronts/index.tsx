import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ExternalLink, Eye, Pencil, Plus, Settings2 } from 'lucide-react'
import { toast } from 'sonner'

import { CreateFrontForm } from './create-form'
import { FrontForm } from './front-form'
import { EditSheet } from '@/components/shared/admin/edit-sheet'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { Button } from '@/components/ui/button'
import { adminFrontsQuery, useFrontMutations } from '@/hooks/api/admin/fronts'
import { useEditingFront } from '@/hooks/use-editing-front'
import { withToast } from '@/hooks/use-crud-toast'
import { SITE_URL } from '@/lib/seo'
import { cn } from '@/lib/utils'
import type { AdminFront } from '@/server/functions/admin/fronts'

function Badge({ tone, children }: { tone: 'on' | 'off'; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center border px-2 py-0.5 text-xs', tone === 'on' ? 'border-cobalt/40 text-cobalt' : 'border-line-strong text-mute')}>
      {children}
    </span>
  )
}

export default function Fronts() {
  const { data: fronts } = useSuspenseQuery(adminFrontsQuery())
  const editing = useEditingFront()
  const m = useFrontMutations()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<AdminFront | 'new' | null>(null)

  /** Opens this site's own address showing the front, for the signed-in owner only. */
  const preview = async (front: AdminFront) => {
    // Open the tab first: browsers block windows opened after a network request.
    const tab = window.open('', '_blank')
    try {
      await m.preview.mutateAsync(front.slug)
    } catch (err) {
      tab?.close()
      toast.error(err instanceof Error ? err.message : 'Could not start the preview')
      return
    }
    // A fresh address, so a copy of Main kept by the CDN is never shown instead.
    const url = `/?preview=${encodeURIComponent(front.slug)}`
    if (tab) tab.location.href = url
    else window.location.href = url
  }

  return (
    <div className="max-w-4xl">
      <AdminPageHeader
        title="Fronts"
        description="Other versions of your site, each on its own address, for the different people you contact. A front only stores what it changes; everything else follows Main."
        actions={
          <Button onClick={() => setSheet('new')}>
            <Plus /> New front
          </Button>
        }
      />

      <ul className="divide-y divide-line border border-line bg-paper-2">
        {fronts.map((front) => {
          const address = front.isMain ? new URL(SITE_URL).host : front.host
          const live = front.isMain || (front.enabled && front.host)
          return (
            <li key={front.slug} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{front.name}</p>
                  {front.isMain ? (
                    <Badge tone="on">Always on</Badge>
                  ) : (
                    <>
                      <Badge tone={front.enabled ? 'on' : 'off'}>{front.enabled ? 'On' : 'Off'}</Badge>
                      <Badge tone={front.indexable ? 'on' : 'off'}>{front.indexable ? 'In search engines' : 'Hidden from search engines'}</Badge>
                    </>
                  )}
                </div>
                <p className="mt-1 truncate text-sm text-mute">
                  {live && address ? (
                    <a href={`https://${address}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink hover:underline">
                      {address} <ExternalLink className="size-3" />
                    </a>
                  ) : address ? (
                    `${address} (not live until switched on)`
                  ) : (
                    'No address yet'
                  )}
                </p>
                {front.isMain ? <p className="mt-1 text-xs text-mute">The main site. It cannot be renamed, switched off or deleted.</p> : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button asChild variant="outline" size="sm">
                  <Link to="/admin/content" search={{ front: front.isMain ? undefined : front.slug }}>
                    <Pencil /> {editing.slug === front.slug ? 'Editing now' : 'Edit this front'}
                  </Link>
                </Button>
                {!front.isMain ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => void preview(front)} disabled={m.preview.isPending}>
                      <Eye /> Preview
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setSheet(front)} aria-label={`Settings for ${front.name}`}>
                      <Settings2 /> Settings
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {fronts.length === 1 ? (
        <p className="mt-4 text-sm text-mute">No fronts yet. Create one, write its wording while it is switched off, preview it, then switch it on.</p>
      ) : null}

      <EditSheet
        open={sheet !== null}
        onOpenChange={(open) => !open && setSheet(null)}
        title={sheet === 'new' ? 'New front' : (sheet?.name ?? '')}
        description={sheet === 'new' ? undefined : 'Name, address and who can see it.'}
      >
        {sheet === 'new' ? (
          <CreateFrontForm
            onSubmit={async (value) => {
              const ok = await withToast(m.create.mutateAsync(value), 'Front created. It stays switched off until you switch it on.')
              if (ok) setSheet(null)
            }}
          />
        ) : sheet ? (
          <FrontForm
            key={sheet.slug}
            front={sheet}
            onSubmit={async (value) => {
              const ok = await withToast(m.update.mutateAsync(value), 'Front saved. Its address updates within a minute.')
              if (ok) setSheet(null)
            }}
            onDelete={async () => {
              const ok = await withToast(m.remove.mutateAsync(sheet.slug), 'Front deleted')
              if (!ok) return
              setSheet(null)
              // Stop editing a front that no longer exists.
              if (editing.slug === sheet.slug) void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, front: undefined }) })
            }}
          />
        ) : null}
      </EditSheet>
    </div>
  )
}

import { useSuspenseQuery } from '@tanstack/react-query'
import { GripVertical, Pencil, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'

import { ConfirmDelete } from './confirm-delete'
import { Button } from '@/components/ui/button'
import { SortableList } from '@/components/ui/custom/sortable-list'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { adminPlacementsQuery, usePlacementMutations } from '@/hooks/api/admin/placements'
import { withToast } from '@/hooks/use-crud-toast'
import { useEditingFront } from '@/hooks/use-editing-front'
import { orderItems, placementMap } from '@/lib/front-placement'
import { cn } from '@/lib/utils'
import type { PlaceableItem, Placement, PlacementChoice, PlacementKind } from '@/lib/front-placement'

type FeaturedChoice = 'main' | 'yes' | 'no'

const toChoice = (itemId: string, row: Placement | undefined): PlacementChoice => ({
  itemId,
  hidden: row?.hidden ?? false,
  featured: row?.featured ?? null,
  sortOrder: row?.sortOrder ?? null,
})

interface FrontPlacementRowsProps<T extends PlaceableItem> {
  kind: PlacementKind
  /** The whole library list, in Main's order. */
  items: Array<T>
  /** False for an item that is a draft or hidden on Main: it shows on no front. */
  isShownOnMain: (item: T) => boolean
  /** Shown in place of the switch for such an item, e.g. "Draft on Main". */
  offOnMainLabel: string
  /** Plural noun for the copy, e.g. "projects". */
  noun: string
  renderMain: (item: T) => React.ReactNode
  renderLeading?: (item: T) => React.ReactNode
  onEdit: (item: T) => void
  /** Projects only: what "featured" means on this list. */
  featured?: { label: string }
}

/**
 * The shared library as one front shows it: show or hide, drag to reorder
 * and (projects) feature, saved for that front only. The items themselves
 * stay shared; adding and deleting happens on Main.
 */
export function FrontPlacementRows<T extends PlaceableItem>({
  kind,
  items,
  isShownOnMain,
  offOnMainLabel,
  noun,
  renderMain,
  renderLeading,
  onEdit,
  featured,
}: FrontPlacementRowsProps<T>) {
  const { slug, name } = useEditingFront()
  const { data: placements } = useSuspenseQuery(adminPlacementsQuery(slug, kind))
  const m = usePlacementMutations(slug, kind)
  const rows = placementMap(placements, kind)
  const ordered = orderItems(items, placements, kind)

  const save = (choice: PlacementChoice, success: string) => void withToast(m.save.mutateAsync([choice]), success)

  // A reorder gives every item an order, so the list is fully ordered from then on.
  const reorder = (next: Array<T>) =>
    m.save.mutate(next.map((item, index) => ({ ...toChoice(item.id, rows.get(item.id)), sortOrder: index + 1 })), {
      onError: (err) => toast.error(err.message || 'Could not save the order'),
    })

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 border border-line bg-paper-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 text-sm">
          <p>
            <span className="font-medium">These choices apply to {name} only.</span>{' '}
            <span className="text-mute">
              {featured ? 'Hide, reorder and feature' : 'Hide and reorder'} {noun} here without changing Main or other fronts. Editing an
              item changes it on every front. To add or delete {noun}, switch to Main.
            </span>
          </p>
          {rows.size === 0 ? <p className="mt-1 text-mute">Same as Main.</p> : null}
        </div>
        {rows.size > 0 ? (
          <ConfirmDelete
            title={`Reset ${noun} to Main?`}
            description={`This front's own choices for ${noun} are deleted, and it shows the same ${noun}, in the same order, as Main again. This cannot be undone.`}
            confirmLabel="Reset to Main"
            onConfirm={() => void withToast(m.reset.mutateAsync(), `Reset. ${name} now shows ${noun} as Main does.`)}
            trigger={
              <Button type="button" variant="ghost" size="sm" className="w-fit shrink-0 text-mute hover:text-ink">
                <RotateCcw /> Reset to Main
              </Button>
            }
          />
        ) : null}
      </div>

      {ordered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong p-8 text-sm text-mute">Nothing here yet. Add {noun} on Main.</p>
      ) : (
        <SortableList
          items={ordered}
          getId={(i) => i.id}
          onReorder={reorder}
          className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper-2"
          renderItem={(item, handle) => {
            const row = rows.get(item.id)
            const onMain = isShownOnMain(item)
            const dimmed = !onMain || row?.hidden === true
            const featuredValue: FeaturedChoice = row?.featured == null ? 'main' : row.featured ? 'yes' : 'no'
            return (
              <div className={cn('flex items-center gap-3 px-3 py-3 sm:px-4', handle.isDragging && 'bg-paper-2')}>
                <button
                  type="button"
                  {...handle.attributes}
                  {...handle.listeners}
                  aria-label="Drag to reorder on this front"
                  className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-mute hover:text-ink active:cursor-grabbing"
                >
                  <GripVertical className="size-4" />
                </button>
                {renderLeading ? <div className={cn('shrink-0', dimmed && 'opacity-50')}>{renderLeading(item)}</div> : null}
                <button type="button" onClick={() => onEdit(item)} className={cn('min-w-0 flex-1 text-left', dimmed && 'opacity-50')}>
                  {renderMain(item)}
                </button>
                {onMain ? (
                  <>
                    {featured ? (
                      <Select
                        value={featuredValue}
                        onValueChange={(value: FeaturedChoice) =>
                          save(
                            { ...toChoice(item.id, row), featured: value === 'main' ? null : value === 'yes' },
                            value === 'main' ? 'Follows Main again' : value === 'yes' ? `Featured on ${name}` : `Not featured on ${name}`,
                          )
                        }
                      >
                        <SelectTrigger size="sm" className="w-32 sm:w-44" aria-label={`${featured.label} on ${name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="main">As Main ({item.featured ? 'featured' : 'not featured'})</SelectItem>
                          <SelectItem value="yes">Featured here</SelectItem>
                          <SelectItem value="no">Not featured here</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Switch
                      checked={!row?.hidden}
                      onCheckedChange={(visible) =>
                        save({ ...toChoice(item.id, row), hidden: !visible }, visible ? `Shown on ${name}` : `Hidden on ${name}`)
                      }
                      aria-label={row?.hidden ? `Show on ${name}` : `Hide on ${name}`}
                    />
                  </>
                ) : (
                  <span className="shrink-0 text-xs text-mute">{offOnMainLabel}</span>
                )}
                <Button type="button" variant="ghost" size="icon" className="text-mute" onClick={() => onEdit(item)} aria-label="Edit (every front)">
                  <Pencil />
                </Button>
              </div>
            )
          }}
        />
      )}
    </div>
  )
}

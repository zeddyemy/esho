import { RotateCcw } from 'lucide-react'

import { ConfirmDelete } from '@/components/shared/admin/confirm-delete'
import { Button } from '@/components/ui/button'

/** "Reset to Main" with a confirm: deletes what a front changed, so it follows Main again. */
export function ResetToMain({ title, description, onConfirm }: { title: string; description: string; onConfirm: () => void }) {
  return (
    <ConfirmDelete
      title={title}
      description={description}
      confirmLabel="Reset to Main"
      onConfirm={onConfirm}
      trigger={
        <Button type="button" variant="ghost" size="sm" className="text-mute hover:text-ink">
          <RotateCcw /> Reset to Main
        </Button>
      }
    />
  )
}

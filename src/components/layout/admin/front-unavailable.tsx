import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'

/** Why the front in the address (`?front=`) could not be opened for editing. */
export interface FrontProblem {
  slug: string
  /** `missing`: no front has that short name. `unavailable`: the list of fronts could not be loaded. */
  reason: 'missing' | 'unavailable'
}

/**
 * Shown in place of every admin screen while the chosen front cannot be
 * opened. No editor is shown, so nothing typed here can land on Main by mistake.
 */
export function FrontUnavailable({ problem }: { problem: FrontProblem }) {
  const router = useRouter()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const retry = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'fronts'] })
    await router.invalidate()
  }

  return (
    <div role="alert" className="max-w-xl border border-line-strong bg-paper-2 p-6">
      <h2 className="text-lg font-medium text-ink">
        {problem.reason === 'missing' ? `There is no front called "${problem.slug}"` : `The "${problem.slug}" front could not be loaded`}
      </h2>
      <p className="mt-2 text-sm text-mute">
        {problem.reason === 'missing'
          ? 'It may have been deleted or renamed. Nothing is shown here, so you cannot change the main site by mistake.'
          : 'This is usually a short connection problem. Nothing is shown here, so you cannot change the main site by mistake.'}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="button" onClick={() => void retry()}>
          Try again
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, front: undefined }) })}
        >
          Edit Main instead
        </Button>
      </div>
    </div>
  )
}

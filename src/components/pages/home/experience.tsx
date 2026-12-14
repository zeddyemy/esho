import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'

import { Reveal } from '@/components/ui/custom/reveal'
import { formatYearRange } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Experience as ExperienceItem } from '@/types'

/**
 * Recent roles at a glance: dates, title and company only. Summaries and
 * stack live on /about, so the homepage stays short.
 */
export default function Experience({
  items,
  linkHash,
  tinted = false,
}: {
  items: Array<ExperienceItem>
  linkHash?: string
  /** Sits on the tinted background, to break up a run of plain sections. */
  tinted?: boolean
}) {
  const roles = items.filter((e) => e.kind === 'work').slice(0, 3)
  if (roles.length === 0) return null

  return (
    <section className={cn('section-y border-t border-line', tinted && 'bg-paper-2')}>
      <div className="container-site">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title font-display">Experience</h2>
          <Link to="/about" hash={linkHash} className="link-underline inline-flex items-center gap-1.5 text-sm">
            Full background
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
        <ol className="mt-5 md:mt-6">
          {roles.map((role, i) => (
            <li key={role.id} className="border-t border-line py-4 last:pb-0 md:py-5">
              <Reveal delay={i * 0.06} y={16} className="grid gap-y-1 md:grid-cols-[32%_1fr_auto] md:items-center md:gap-x-8">
                <h3 className="font-medium lg:text-lg">{role.title}</h3>
                <p className="text-sm text-ink-2 md:text-base">
                  {role.organisation}
                  {role.location ? `, ${role.location}` : ''}
                </p>
                <p className="text-meta text-mute">{formatYearRange(role.startDate, role.endDate)}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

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
      <div className="container-site grid gap-12 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="md:sticky md:top-28">
            <h2 className="section-title font-display">Experience</h2>
            <Link to="/about" hash={linkHash} className="link-underline group mt-4 inline-flex items-center gap-1.5 text-sm">
              Full background
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>

        <ol className="md:col-span-8">
          {roles.map((role, i) => (
            <li key={role.id} className="border-t border-line py-6 first:border-t-0 first:pt-0 last:pb-0 md:py-6">
              <Reveal delay={i * 0.06} y={16} className="grid gap-2 sm:grid-cols-8 sm:gap-4">
                <p className="text-meta pt-1.5 text-mute sm:col-span-2">{formatYearRange(role.startDate, role.endDate)}</p>
                <div className="sm:col-span-6">
                  <h3 className="text-xl font-medium">{role.title}</h3>
                  <p className="mt-1 text-mute">
                    {role.organisation}
                    {role.location ? `, ${role.location}` : ''}
                  </p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

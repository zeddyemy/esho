import { ArrowUpRight } from 'lucide-react'

import { Reveal } from '@/components/ui/custom/reveal'
import { formatMonthYear } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Experience } from '@/types'

function period(item: Experience) {
  return `${formatMonthYear(item.startDate)} \u2013 ${item.endDate ? formatMonthYear(item.endDate) : 'Present'}`
}

/** Work history as a full timeline, education as a compact list beneath. */
export default function Timeline({ items }: { items: Array<Experience> }) {
  const work = items.filter((e) => e.kind === 'work')
  const education = items.filter((e) => e.kind === 'education')
  if (items.length === 0) return null

  return (
    <section id="experience" className="section-y scroll-mt-20 border-t border-line">
      <div className="container-site">
        {work.length ? (
          <>
            <h2 className="section-title font-display">Experience</h2>

            <ol className="mt-5 md:mt-6">
              {work.map((role, i) => (
                <li key={role.id} className="border-t border-line py-5 last:pb-0">
                  <Reveal delay={0.04 * i} y={16} className="grid gap-3 md:grid-cols-12 md:gap-5">
                    <p className="text-meta text-mute md:col-span-3 md:pt-1">{period(role)}</p>
                    <div className="md:col-span-4 lg:col-span-3">
                      <h3 className="text-lg font-medium">{role.title}</h3>
                      <p className="mt-1 text-mute">
                        {role.url ? (
                          <a href={role.url} target="_blank" rel="noreferrer" className="link-static">
                            {role.organisation}
                          </a>
                        ) : (
                          role.organisation
                        )}
                        {role.location ? `, ${role.location}` : ''}
                      </p>
                    </div>
                    <div className="md:col-span-5 lg:col-span-6">
                      <p className="leading-relaxed text-ink-2">{role.summary}</p>
                      {role.highlights.length ? (
                        // The wrapper carries the prose styles, so the list gets its dashes and tight spacing.
                        <div className="prose-editorial mt-4 text-base">
                          <ul>
                            {role.highlights.map((h) => (
                              <li key={h}>{h}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {role.stack.length ? <p className="text-meta mt-5 text-mute">{role.stack.join(' / ')}</p> : null}
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </>
        ) : null}

        {education.length ? (
          <div className={cn('grid gap-3 md:grid-cols-12 md:gap-8', work.length > 0 && 'mt-8 border-t border-line pt-8')}>
            <h3 className="section-title font-display md:col-span-3">Education</h3>
            {/* Rules are drawn per cell, so an odd count leaves no empty cell. */}
            <ul className="grid md:col-span-9 md:grid-cols-2">
              {education.map((edu) => (
                <li
                  key={edu.id}
                  className="border-line py-5 max-md:not-first:border-t md:py-0 md:pr-8 md:even:border-l md:even:pl-8 md:odd:last:col-span-2 md:nth-[n+3]:border-t md:nth-[n+3]:mt-5 md:nth-[n+3]:pt-5"
                >
                  <p className="text-meta text-mute">{period(edu)}</p>
                  <p className="mt-3 text-lg font-medium">{edu.title}</p>
                  <p className="mt-1 text-mute">
                    {edu.url ? (
                      <a href={edu.url} target="_blank" rel="noreferrer" className="link-static inline-flex items-center gap-1">
                        {edu.organisation}
                        <ArrowUpRight className="size-3.5" />
                      </a>
                    ) : (
                      edu.organisation
                    )}
                  </p>
                  {edu.summary ? <p className="mt-3 text-sm leading-relaxed text-mute">{edu.summary}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  )
}

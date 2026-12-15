import { ArrowUpRight } from 'lucide-react'

import AboutSection from './section'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { formatMonthYear } from '@/lib/format'
import type { Experience } from '@/types'

function period(item: Experience) {
  return `${formatMonthYear(item.startDate)} – ${item.endDate ? formatMonthYear(item.endDate) : 'Present'}`
}

function OrganisationLink({ item }: { item: Experience }) {
  return (
    <a href={item.url} target="_blank" rel="noreferrer" className="link-static inline-flex items-center gap-1">
      {item.organisation}
      <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
    </a>
  )
}

function RoleHeading({ role }: { role: Experience }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-base font-semibold lg:text-lg">{role.title}</span>
        <span className="text-sm font-normal text-mute">
          {role.organisation}
          {role.location ? `, ${role.location}` : ''}
        </span>
      </span>
      <span className="text-meta shrink-0 font-normal text-mute">{period(role)}</span>
    </span>
  )
}

export default function Timeline({ work, education }: { work: Array<Experience>; education: Array<Experience> }) {
  return (
    <>
      {work.length ? (
        <AboutSection id="experience" title="Experience">
          {/* Keep the write-ups in server HTML. The shadcn content class styles its inner wrapper. */}
          <Accordion type="multiple" className="-my-4 [&_[data-slot=accordion-content][data-state=closed]]:hidden">
            {work.map((role) => {
              const hasDetails = role.summary || role.highlights.length || role.stack.length || role.url
              return (
                <AccordionItem key={role.id} value={role.id}>
                  {hasDetails ? (
                    <>
                      <AccordionTrigger className="cursor-pointer items-center hover:text-cobalt hover:no-underline data-[state=open]:text-cobalt">
                        <RoleHeading role={role} />
                      </AccordionTrigger>
                      <AccordionContent forceMount className="max-w-[40rem] pb-6">
                        <div className="flex flex-col items-start gap-4">
                          {role.summary ? <p className="leading-relaxed text-ink-2 sm:text-base">{role.summary}</p> : null}
                          {role.highlights.length ? (
                            <ul className="flex list-disc flex-col gap-2 pl-4 text-sm/6 text-ink-2 marker:text-cobalt">
                              {role.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
                            </ul>
                          ) : null}
                          {role.stack.length ? <p className="text-meta text-mute">{role.stack.join(' · ')}</p> : null}
                          {role.url ? <OrganisationLink item={role} /> : null}
                        </div>
                      </AccordionContent>
                    </>
                  ) : (
                    <h3 className="py-4 sm:pr-8"><RoleHeading role={role} /></h3>
                  )}
                </AccordionItem>
              )
            })}
          </Accordion>
        </AboutSection>
      ) : null}

      {education.length ? (
        <AboutSection id="education" title="Education">
          <ol className="flex flex-col gap-6">
            {education.map((edu) => (
              <li key={edu.id} className="grid gap-x-5 gap-y-1 lg:grid-cols-[1fr_auto] lg:items-baseline">
                <h3 className="font-medium">{edu.title}</h3>
                <p className="text-meta text-mute">{period(edu)}</p>
                <p className="col-start-1 text-sm text-mute">
                  {edu.url ? <OrganisationLink item={edu} /> : edu.organisation}
                </p>
                {edu.summary ? <p className="col-start-1 text-sm text-ink-2">{edu.summary}</p> : null}
              </li>
            ))}
          </ol>
        </AboutSection>
      ) : null}
    </>
  )
}

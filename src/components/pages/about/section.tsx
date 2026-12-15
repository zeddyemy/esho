import { cn } from '@/lib/utils'

/** Keep the section title and reading column aligned all the way down About. */
export default function AboutSection({
  id,
  title,
  intro,
  tinted,
  children,
}: {
  id: string
  title: string
  intro?: string
  tinted?: boolean
  children: React.ReactNode
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('section-y scroll-mt-16 border-t border-line', tinted && 'bg-paper-2')}>
      <div className="container-site grid gap-5 md:grid-cols-12 md:gap-8">
        <div className="min-w-0 md:col-span-4">
          <h2 id={`${id}-title`} className="section-title font-display wrap-anywhere">{title}</h2>
          {intro ? <p className="mt-2 max-w-xs text-sm/6 text-mute">{intro}</p> : null}
        </div>
        <div className="min-w-0 wrap-anywhere md:col-span-8">{children}</div>
      </div>
    </section>
  )
}

import { MediaImage } from '@/components/shared/media-image'
import { Reveal } from '@/components/ui/custom/reveal'
import { cn } from '@/lib/utils'
import type { Project } from '@/types'

/** Project details beside the write-up, with optional outcomes and gallery. */
export default function CaseStudy({
  project,
  bodyHtml,
  showOutcomes,
  showGallery,
}: {
  project: Project
  bodyHtml: string
  showOutcomes: boolean
  showGallery: boolean
}) {
  const metrics = showOutcomes ? project.metrics : []
  const gallery = showGallery ? project.gallery : []
  const facts = [
    { label: 'Role', value: project.role },
    { label: 'Client', value: project.client },
    { label: 'Year', value: String(project.year) },
    { label: 'Focus', value: project.tags.join(', ') },
  ].filter((fact) => fact.value)

  return (
    <>
      {metrics.length ? (
        <section className="container-site section-y">
          <h2 className="sr-only">Outcomes</h2>
          <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map((metric, i) => (
              <Reveal key={metric.label} delay={i * 0.06} className="border-t border-ink pt-5">
                <dt className="sr-only">{metric.label}</dt>
                <dd>
                  <span className="block font-display section-title">{metric.value}</span>
                  <span className="mt-2 block text-mute">{metric.label}</span>
                </dd>
              </Reveal>
            ))}
          </dl>
        </section>
      ) : null}

      <section className={cn('container-site grid gap-7 pb-10 md:grid-cols-12 md:gap-8 md:pb-14', !metrics.length && 'pt-6 md:pt-10')}>
        <aside className="min-w-0 wrap-anywhere md:col-span-4 md:pr-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm md:grid-cols-1 md:gap-y-5">
            {facts.map((fact) => (
              <div key={fact.label} className="max-md:odd:last:col-span-2">
                <dt className="text-mute">{fact.label}</dt>
                <dd className="mt-1 font-medium">{fact.value}</dd>
              </div>
            ))}
            {project.stack.length ? (
              <div className="max-md:odd:col-span-full">
                <dt className="text-mute">Built with</dt>
                <dd className="mt-1 leading-relaxed">{project.stack.join(', ')}</dd>
              </div>
            ) : null}
          </dl>
        </aside>
        <div className="prose-editorial max-w-[40rem] min-w-0 md:col-span-8" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
      </section>

      {gallery.length ? (
        <section className="container-site grid gap-5 pb-10 md:grid-cols-2 md:pb-14">
          <h2 className="sr-only">Gallery</h2>
          {gallery.map((image, i) => {
            const wide = gallery.length % 2 === 1 && i === 0
            return (
              <Reveal key={image.src + i} className={cn(wide && 'md:col-span-2')}>
                <figure>
                  <MediaImage image={image} sizes={wide ? '100vw' : '(min-width: 768px) 50vw, 100vw'} />
                  {image.alt ? <figcaption className="mt-3 text-sm text-mute">{image.alt}</figcaption> : null}
                </figure>
              </Reveal>
            )
          })}
        </section>
      ) : null}
    </>
  )
}

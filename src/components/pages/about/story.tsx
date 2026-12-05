import { Reveal } from '@/components/ui/custom/reveal'
import { cn } from '@/lib/utils'
import type { AboutContent } from '@/types'

/** Story (markdown) followed by numbered working principles in a 2x2 grid. */
export default function Story({ storyHtml, principles }: { storyHtml: string | null; principles: AboutContent['principles'] }) {
  if (!storyHtml && principles.length === 0) return null

  return (
    <section className="section-y border-t border-line">
      {storyHtml ? (
        <div className="container-site grid gap-12 md:grid-cols-12">
          <h2 className="font-display text-3xl tracking-[-0.02em] md:col-span-4 md:text-4xl">The longer version</h2>
          <Reveal className="min-w-0 md:col-span-7 md:col-start-6">
            <div className="prose-editorial text-lg" dangerouslySetInnerHTML={{ __html: storyHtml }} />
          </Reveal>
        </div>
      ) : null}

      {principles.length ? (
        <div className={cn('container-site', storyHtml && 'mt-12 md:mt-16')}>
          <h2 className="font-display text-3xl tracking-[-0.02em] md:text-4xl">How I work</h2>
          <ol className="mt-6 grid gap-px bg-line sm:grid-cols-2 md:mt-8">
            {principles.map((p, i) => (
              <li key={p.title} className="bg-paper sm:pr-10 sm:even:pl-10">
                <Reveal delay={(i % 2) * 0.08} className="h-full py-6">
                  <span className="font-display text-4xl text-cobalt">{i + 1}</span>
                  <h3 className="mt-3 text-xl font-medium">{p.title}</h3>
                  <p className="mt-2 max-w-md leading-relaxed text-mute">{p.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}

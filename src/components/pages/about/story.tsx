import { Reveal } from '@/components/ui/custom/reveal'
import { cn } from '@/lib/utils'
import type { AboutContent } from '@/types'

/** Story (markdown) followed by numbered working principles in a 2x2 grid. */
export default function Story({ storyHtml, principles }: { storyHtml: string | null; principles: AboutContent['principles'] }) {
  if (!storyHtml && principles.length === 0) return null

  return (
    <section className="section-y border-t border-line">
      {storyHtml ? (
        <div className="container-site grid gap-5 md:grid-cols-12 md:gap-8">
          <h2 className="section-title font-display md:col-span-4">The longer version</h2>
          <Reveal className="min-w-0 max-w-[40rem] md:col-span-8">
            <div className="prose-editorial" dangerouslySetInnerHTML={{ __html: storyHtml }} />
          </Reveal>
        </div>
      ) : null}

      {principles.length ? (
        <div className={cn('container-site', storyHtml && 'mt-8 md:mt-10')}>
          <h2 className="section-title font-display">How I work</h2>
          <ol className="mt-5 grid gap-x-8 sm:grid-cols-2">
            {principles.map((p, i) => (
              <li key={p.title} className="border-t border-line">
                <Reveal delay={(i % 2) * 0.08} className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 py-5">
                  <span className="text-meta text-cobalt">{i + 1}</span>
                  <h3 className="text-lg font-medium">{p.title}</h3>
                  <p className="col-start-2 mt-1 max-w-md text-sm/6 text-mute">{p.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}

import AboutSection from './section'
import { Reveal } from '@/components/ui/custom/reveal'
import { indexLabel } from '@/lib/format'
import type { AboutContent } from '@/types'

export default function Story({ storyHtml, principles }: { storyHtml: string | null; principles: AboutContent['principles'] }) {
  return (
    <>
      {storyHtml ? (
        <AboutSection id="background" title="Background">
          <Reveal className="max-w-[40rem]">
            <div className="prose-editorial" dangerouslySetInnerHTML={{ __html: storyHtml }} />
          </Reveal>
        </AboutSection>
      ) : null}
      {principles.length ? (
        <AboutSection id="approach" title="How I work" tinted>
          <ol className="grid gap-x-8 gap-y-6 lg:grid-cols-2 lg:gap-y-8">
            {principles.map((principle, i) => (
              <li key={principle.title}>
                <Reveal delay={(i % 2) * 0.06} className="grid grid-cols-[auto_1fr] items-baseline gap-x-3">
                  <span aria-hidden className="text-meta text-cobalt">{indexLabel(i)}</span>
                  <h3 className="text-base font-semibold">{principle.title}</h3>
                  <p className="col-start-2 mt-1 max-w-md text-sm/6 text-mute">{principle.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </AboutSection>
      ) : null}
    </>
  )
}

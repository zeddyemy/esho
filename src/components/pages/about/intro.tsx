import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { AboutContent } from '@/types'

export default function AboutIntro({ content }: { content: AboutContent }) {
  return (
    <header className="container-site grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-5 py-8 md:gap-x-10 md:gap-y-6 md:py-12">
      <h1 className="page-title col-span-full min-w-0 font-display md:col-span-1">
        <RevealWords text={content.heading} />
      </h1>
      {content.image ? (
        <div className="animate-clip-reveal relative col-start-2 row-start-2 aspect-[4/5] w-24 md:row-span-3 md:row-start-1 md:w-[min(24vw,15rem)]">
          <MediaImage image={content.image} fill priority sizes="(min-width: 1000px) 240px, (min-width: 768px) 24vw, 96px" />
        </div>
      ) : null}
      <p className="animate-fade-up col-start-1 max-w-2xl leading-relaxed text-ink-2 md:text-lg" style={{ animationDelay: '0.25s' }}>
        {content.lead}
      </p>
      {content.facts.length ? (
        <dl className="animate-fade-up col-span-full grid border-y border-line text-sm md:col-span-1 md:col-start-1" style={{ animationDelay: '0.35s' }}>
          {content.facts.map((fact, i) => (
            <div key={`${i}-${fact.label}`} className="grid grid-cols-[30%_1fr] gap-3 border-line py-3 wrap-anywhere not-first:border-t">
              <dt className="text-mute">{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </header>
  )
}

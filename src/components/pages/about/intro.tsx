import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { AboutContent } from '@/types'

export default function AboutIntro({ content }: { content: AboutContent }) {
  return (
    <header className="container-site grid gap-10 pt-10 pb-12 md:pt-14 lg:grid-cols-12 lg:gap-12 lg:pb-16">
      <div className="lg:col-span-7">
        <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] leading-[1.02]">
          <RevealWords text={content.heading} />
        </h1>
        <p className="animate-fade-up mt-6 max-w-2xl text-lg leading-relaxed text-ink-2 md:text-xl" style={{ animationDelay: '0.25s' }}>
          {content.lead}
        </p>
        {content.facts.length ? (
          // Rules are drawn per cell, so an odd count leaves no empty cell; a lone last fact spans the row.
          <dl className="animate-fade-up mt-8 grid border-t border-line sm:grid-cols-2 md:mt-10" style={{ animationDelay: '0.35s' }}>
            {content.facts.map((fact, i) => (
              <div
                key={`${i}-${fact.label}`}
                className="border-b border-line py-4 pr-4 sm:odd:last:col-span-2 sm:even:border-l sm:even:pl-6"
              >
                <dt className="text-sm text-mute">{fact.label}</dt>
                <dd className="mt-1">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {content.image ? (
        <div className="lg:col-span-4 lg:col-start-9">
          {/* Same size as the homepage portrait, so neither photo takes over the screen. */}
          <div className="animate-clip-reveal relative aspect-[4/5] max-h-[68dvh] w-full max-lg:max-w-sm" style={{ animationDelay: '0.15s' }}>
            <MediaImage image={content.image} fill priority sizes="(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 90vw" />
          </div>
        </div>
      ) : null}
    </header>
  )
}

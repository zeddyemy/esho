import { ArrowDown } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { AboutContent } from '@/types'

export default function AboutIntro({ content, links }: { content: AboutContent; links: Array<{ id: string; label: string }> }) {
  return (
    <header className="container-site pt-8 md:pt-12">
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-4 pb-8 md:gap-x-12 md:pb-10">
        <h1 className="page-title col-span-full min-w-0 self-end font-display md:col-span-1">
          <RevealWords text={content.heading} />
        </h1>
        {content.image ? (
          <div className="animate-clip-reveal relative col-start-2 row-start-2 aspect-[4/5] w-24 md:row-span-3 md:row-start-1 md:w-[min(22vw,13rem)]">
            <MediaImage image={content.image} fill priority sizes="(min-width: 950px) 208px, (min-width: 768px) 22vw, 96px" />
          </div>
        ) : null}
        <p className="animate-fade-up col-start-1 max-w-xl leading-relaxed text-ink-2 md:text-lg" style={{ animationDelay: '0.2s' }}>
          {content.lead}
        </p>
        {links.length ? (
          <nav aria-label="On this page" className="col-span-full grid grid-cols-2 gap-x-5 gap-y-1 self-start min-[460px]:flex min-[460px]:flex-wrap md:col-span-1 md:col-start-1">
            {links.map(({ id, label }) => (
              <a key={id} href={`#${id}`} className="inline-flex w-fit items-center gap-1 py-2 text-sm font-medium transition-colors hover:text-cobalt">
                {label}
                <ArrowDown aria-hidden className="size-3.5 text-cobalt" />
              </a>
            ))}
          </nav>
        ) : null}
      </div>
      {content.facts.length ? (
        <dl className="grid gap-y-4 border-t border-line py-6 md:grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] md:gap-x-8">
          {content.facts.map((fact, i) => (
            <div key={`${i}-${fact.label}`} className="grid grid-cols-[minmax(6rem,30%)_1fr] content-start gap-x-4 gap-y-1 text-sm wrap-anywhere md:grid-cols-1">
              <dt className="text-mute">{fact.label}</dt>
              <dd className="font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </header>
  )
}

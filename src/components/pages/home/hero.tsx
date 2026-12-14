import { Link } from '@tanstack/react-router'
import { ArrowDownRight, ArrowRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { Button } from '@/components/ui/button'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { HeroContent, SiteSettings } from '@/types'

/**
 * Asymmetric split hero: statement and actions on the left, portrait on the
 * right. Entrance motion is CSS-only so it plays from first paint.
 */
export default function Hero({
  content,
  settings,
  workHref,
}: {
  content: HeroContent
  settings: SiteSettings
  /** `#work` when Selected work is on this page, otherwise the Work page. */
  workHref: string
}) {
  const showRole = settings.roleTitle.trim().toLowerCase() !== content.headline.trim().toLowerCase()
  return (
    <section className="container-site grid grid-cols-[auto_1fr] items-center gap-x-4 pt-7 pb-10 md:grid-cols-[1fr_auto] md:gap-x-10 md:py-12 lg:py-14">
      {settings.portrait ? (
        <div className="animate-fade-up relative size-16 overflow-hidden rounded-full md:col-start-2 md:row-span-2 md:row-start-1 md:h-auto md:w-[min(24vw,15rem)] md:rounded-none md:aspect-[4/5]">
          <MediaImage
            image={settings.portrait}
            fill
            priority
            sizes="(min-width: 1000px) 240px, (min-width: 768px) 24vw, 64px"
            imgClassName="object-[50%_30%]"
          />
        </div>
      ) : null}

      <div className="animate-fade-up min-w-0 wrap-anywhere md:col-start-1 md:self-end">
        <p className="font-medium md:sr-only">{settings.ownerName}</p>
        {showRole ? <p className="text-sm text-ink-2">{settings.roleTitle}</p> : null}
        {settings.availability ? (
          <p className="flex items-center gap-2 text-sm text-mute max-md:mt-1 max-md:text-[0.8125rem]">
            {settings.openToWork ? <span className="size-2 shrink-0 rounded-full bg-cobalt" aria-hidden /> : null}
            {settings.availability}
          </p>
        ) : null}
      </div>

      <div className="col-span-full min-w-0 md:col-span-1 md:col-start-1 md:self-start">
        <h1 className="mt-5 max-w-3xl font-display text-[clamp(1.75rem,8.6vw,3.25rem)] leading-[1.02] md:text-[clamp(2.5rem,5.2vw,3.625rem)]">
          <RevealWords text={content.headline} delay={0.05} />
        </h1>
        <p className="animate-fade-up mt-3 max-w-xl leading-relaxed text-ink-2 md:text-lg" style={{ animationDelay: '0.2s' }}>
          {content.subheadline}
        </p>
        <div className="animate-fade-up mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 md:gap-x-7" style={{ animationDelay: '0.3s' }}>
          <Button asChild>
            <Link to="/contact">
              {content.primaryCta}
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
          <Button asChild variant="link" className="has-[>svg]:px-0">
            <a href={workHref}>
              {content.secondaryCta}
              <ArrowDownRight data-icon="inline-end" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  )
}

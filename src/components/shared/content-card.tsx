import { ArrowUpRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { cn } from '@/lib/utils'
import type { ImageAsset } from '@/types'

interface ContentCardProps {
  /** Renders the typed link that wraps the whole card. */
  link: (props: { className: string; children: React.ReactNode }) => React.ReactNode
  image?: ImageAsset | null
  fallbackSrc?: string
  meta: string
  title: string
  summary?: string
  detail?: string
  /** Compact cards keep a small square thumbnail beside the heading at every size. */
  layout?: 'stack' | 'row' | 'compact'
  sizes: string
  headingLevel?: 'h2' | 'h3'
}

export function ContentCard({
  link,
  image,
  fallbackSrc,
  meta,
  title,
  summary,
  detail,
  layout = 'stack',
  sizes,
  headingLevel: Heading = 'h2',
}: ContentCardProps) {
  const compact = layout === 'compact'
  const row = layout === 'row'
  const media = image?.src || fallbackSrc ? (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden border-line bg-paper-2',
        compact ? 'size-12 border sm:size-14' : 'aspect-video border-b',
        row && 'sm:aspect-auto sm:min-h-44 sm:w-[30%] sm:border-r sm:border-b-0',
      )}
    >
      {image?.src ? (
        <MediaImage image={image} fill sizes={sizes} imgClassName="transition-transform motion-ok:group-hover:scale-[1.03]" />
      ) : (
        <img
          src={fallbackSrc}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-700 motion-ok:group-hover:scale-[1.03]"
        />
      )}
    </div>
  ) : null

  return link({
    className: cn(
      'group flex h-full flex-col border border-line bg-paper transition-colors hover:border-line-strong hover:bg-paper-2/50 focus-visible:border-ink',
      row && 'sm:flex-row',
    ),
    children: (
      <>
        {!compact ? media : null}
        <div className={cn('flex min-w-0 flex-1 flex-col gap-3 p-4 wrap-anywhere sm:p-5', row && 'sm:justify-center md:p-6')}>
          <div className="flex items-start gap-3 sm:gap-4">
            {compact ? media : null}
            <div className={cn('flex min-w-0 flex-1 flex-col gap-1', compact && 'flex-col-reverse self-center')}>
              <p className="text-meta text-mute">{meta}</p>
              <Heading className={cn('font-display text-xl/tight transition-colors group-hover:text-cobalt', row && 'md:text-2xl/tight')}>
                {title}
              </Heading>
            </div>
            <ArrowUpRight aria-hidden className="size-5 shrink-0 text-mute transition-[color,translate] group-hover:text-cobalt motion-ok:group-hover:translate-x-0.5 motion-ok:group-hover:-translate-y-0.5" />
          </div>
          {summary ? <p className={cn('text-sm/6 text-ink-2', row && 'max-w-xl lg:text-base/6')}>{summary}</p> : null}
          {detail ? <p className="text-meta mt-auto text-mute">{detail}</p> : null}
        </div>
      </>
    ),
  })
}

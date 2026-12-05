import { ArrowUpRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { cn } from '@/lib/utils'
import type { ImageAsset } from '@/types'

interface ContentCardProps {
  /** Renders the link that wraps the whole card, e.g. `(p) => <Link to="/work/$slug" params={{ slug }} {...p} />`. */
  link: (props: { className: string; children: React.ReactNode }) => React.ReactNode
  image?: ImageAsset | null
  /** Shown when there is no `image` (articles fall back to their generated share image). */
  fallbackSrc?: string
  /** Small line above the title: date, year, role. */
  meta: string
  title: string
  summary?: string
  /** Small line under the summary: tags or tools. */
  detail?: string
  /** Label on the bar at the foot of the card. */
  action: string
  /**
   * `stack`: image above the text. `row`: image beside the text from 640px,
   * for a short list that should fill the row.
   */
  layout?: 'stack' | 'row'
  /** Phones show a small thumbnail beside the text, so several cards fit on one screen. */
  compactOnPhone?: boolean
  sizes: string
  headingLevel?: 'h2' | 'h3'
}

/**
 * One clickable card for a project or an article. The border sets each item
 * apart, the whole card is the link, and the bar at the foot fills on hover
 * so it is clear what a click does.
 */
export function ContentCard({
  link,
  image,
  fallbackSrc,
  meta,
  title,
  summary,
  detail,
  action,
  layout = 'stack',
  compactOnPhone = false,
  sizes,
  headingLevel: Heading = 'h2',
}: ContentCardProps) {
  const row = layout === 'row'
  const hasMedia = Boolean(image?.src || fallbackSrc)

  return link({
    className: cn(
      'group flex h-full border border-line bg-paper transition-colors duration-300 hover:border-ink focus-visible:border-ink',
      row ? 'flex-col sm:flex-row' : compactOnPhone ? 'flex-row sm:flex-col' : 'flex-col',
    ),
    children: (
      <>
        {hasMedia ? (
          <div
            className={cn(
              'relative shrink-0 overflow-hidden border-line bg-paper-2',
              row
                ? 'aspect-[16/9] border-b sm:aspect-auto sm:min-h-56 sm:w-[38%] sm:border-r sm:border-b-0'
                : compactOnPhone
                  ? 'w-28 border-r sm:aspect-[3/2] sm:w-auto sm:border-r-0 sm:border-b'
                  : 'aspect-[3/2] border-b',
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
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className={cn('flex-1 p-4 sm:p-5', row && 'sm:p-6 lg:p-8')}>
            <p className="text-meta flex items-start justify-between gap-3 text-mute">
              <span className="min-w-0 wrap-anywhere">{meta}</span>
              {compactOnPhone ? <ArrowUpRight aria-hidden className="size-4 shrink-0 text-ink sm:hidden" /> : null}
            </p>
            <Heading
              className={cn(
                // Line height rides on the size classes: cn() would drop a separate leading-tight.
                'mt-2 font-display wrap-anywhere transition-colors group-hover:text-cobalt',
                row ? 'text-2xl/tight md:text-3xl/tight' : 'text-xl/tight sm:text-2xl/tight',
              )}
            >
              {title}
            </Heading>
            {summary ? (
              <p className={cn('mt-2 text-sm leading-relaxed text-mute', row ? 'max-w-xl sm:text-base' : 'line-clamp-3', compactOnPhone && 'max-sm:line-clamp-2')}>
                {summary}
              </p>
            ) : null}
            {/* Not through cn(): tailwind-merge would drop text-meta in favour of the colour class. */}
            {detail ? <p className={`text-meta mt-3 text-ink-2 ${compactOnPhone ? 'max-sm:hidden' : ''}`}>{detail}</p> : null}
          </div>

          <p
            className={cn(
              'flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm font-medium transition-colors duration-300 group-hover:border-ink group-hover:bg-ink group-hover:text-paper group-focus-visible:border-ink group-focus-visible:bg-ink group-focus-visible:text-paper sm:px-5',
              row && 'sm:px-6 lg:px-8',
              compactOnPhone && 'max-sm:hidden',
            )}
          >
            {action}
            <ArrowUpRight aria-hidden className="size-4 transition-transform duration-300 motion-ok:group-hover:translate-x-0.5 motion-ok:group-hover:-translate-y-0.5" />
          </p>
        </div>
      </>
    ),
  })
}

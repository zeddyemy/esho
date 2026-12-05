import { Link } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'

import PostEnd from './post-end'
import SoundtrackPlayer from './soundtrack-player'
import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import { postQuery } from '@/hooks/api/content'
import { settingsQuery } from '@/hooks/api/site'
import { formatDate } from '@/lib/format'
import { isSectionVisible } from '@/lib/sections'
import { cn } from '@/lib/utils'

const readingColumn = 'mx-auto max-w-[40rem]'

export default function PostPage({ slug }: { slug: string }) {
  const { data } = useSuspenseQuery(postQuery(slug))
  const { data: settings } = useSuspenseQuery(settingsQuery())
  const { post, bodyHtml, more } = data

  return (
    <article>
      <header className="container-site pt-8 md:pt-10">
        <Link to="/writing" className="link-underline inline-flex items-center gap-2 text-sm text-mute hover:text-ink">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Writing
        </Link>
        <div className={cn(readingColumn, 'mt-8 md:mt-10')}>
          <p className="text-meta animate-fade-up text-mute">
            {formatDate(post.publishedAt)} / {post.readingMinutes} min read
            {post.tags.length ? ` / ${post.tags.join(', ')}` : ''}
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.05] tracking-[-0.03em]">
            <RevealWords text={post.title} />
          </h1>
          <p className="animate-fade-up mt-4 text-xl leading-relaxed text-ink-2" style={{ animationDelay: '0.2s' }}>
            {post.excerpt}
          </p>
          <p className="animate-fade-up mt-5 text-sm text-mute" style={{ animationDelay: '0.3s' }}>
            By {settings.ownerName}
          </p>
        </div>
      </header>

      {post.cover ? (
        <div className="container-site mt-10 md:mt-12">
          <div className="animate-clip-reveal relative mx-auto aspect-[16/9] max-w-3xl" style={{ animationDelay: '0.15s' }}>
            <MediaImage image={post.cover} fill priority sizes="(min-width: 768px) 768px, 100vw" />
          </div>
        </div>
      ) : null}

      {post.soundtrack ? (
        <div className="container-site mt-8 md:mt-10">
          <div className={readingColumn}>
            <SoundtrackPlayer key={post.id} soundtrack={post.soundtrack} whatsappVisible={Boolean(settings.whatsapp)} />
          </div>
        </div>
      ) : null}

      <div className={cn('container-site', post.soundtrack ? 'pt-10 pb-14 md:pt-12 md:pb-20' : 'py-12 md:py-16')}>
        <div className={readingColumn}>
          <div className="prose-editorial text-lg" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
          {isSectionVisible(settings, 'post.end') ? <PostEnd key={post.id} post={post} ownerName={settings.ownerName} /> : null}
        </div>
      </div>

      {more.length && isSectionVisible(settings, 'post.more') ? (
        <aside className="section-y border-t border-line">
          <div className="container-site">
            <h2 className="font-display section-title">Keep reading</h2>
            <ul className="mt-10 grid gap-px bg-line md:grid-cols-2">
              {more.map((p) => (
                <li key={p.id} className="bg-paper md:pr-8 md:even:pl-8">
                  <Link to="/writing/$slug" params={{ slug: p.slug }} className="group block py-6">
                    <p className="text-meta text-mute">{formatDate(p.publishedAt)}</p>
                    <h3 className="mt-2 font-display text-2xl leading-snug transition-colors group-hover:text-cobalt">{p.title}</h3>
                    <p className="mt-2 text-mute">{p.excerpt}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      ) : null}
    </article>
  )
}

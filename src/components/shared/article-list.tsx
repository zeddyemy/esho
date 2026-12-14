import { Link } from '@tanstack/react-router'

import { ContentCard } from '@/components/shared/content-card'
import { Reveal } from '@/components/ui/custom/reveal'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PostSummary } from '@/types'

/** Short lists use full rows so one article doesn't leave two empty columns. */
export function ArticleList({ posts, headingLevel }: { posts: Array<PostSummary>; headingLevel: 'h2' | 'h3' }) {
  const rows = posts.length <= 2
  return (
    <ol className={cn('grid gap-4', !rows && 'sm:grid-cols-2 lg:grid-cols-3')}>
      {posts.map((post, i) => (
        <li key={post.id}>
          <Reveal delay={Math.min(i, 4) * 0.05} y={16} className="h-full">
            <ContentCard
              link={(props) => <Link to="/writing/$slug" params={{ slug: post.slug }} {...props} />}
              image={post.cover}
              fallbackSrc={`/og/writing/${post.slug}`}
              meta={`${formatDate(post.publishedAt)} · ${post.readingMinutes} min read`}
              title={post.title}
              headingLevel={headingLevel}
              summary={post.excerpt}
              detail={post.tags.join(' / ')}
              layout={rows ? 'row' : 'stack'}
              sizes={
                rows
                  ? '(min-width: 1152px) 320px, (min-width: 640px) 30vw, 100vw'
                  : '(min-width: 1152px) 350px, (min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw'
              }
            />
          </Reveal>
        </li>
      ))}
    </ol>
  )
}

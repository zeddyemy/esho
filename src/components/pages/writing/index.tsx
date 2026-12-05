import { Link } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'

import { ContentCard } from '@/components/shared/content-card'
import { PageIntro } from '@/components/shared/page-intro'
import { Reveal } from '@/components/ui/custom/reveal'
import { postsQuery } from '@/hooks/api/content'
import { pageHeaderQuery } from '@/hooks/api/site'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Up to this many articles are shown as full-width rows; more than that become a three-column grid. */
const ROW_LIMIT = 2

export default function Writing() {
  const { data: header } = useSuspenseQuery(pageHeaderQuery('writing'))
  const { data: posts } = useSuspenseQuery(postsQuery())
  const rows = posts.length <= ROW_LIMIT

  return (
    <>
      <PageIntro heading={header.heading} body={header.body} />
      <section className="container-site pb-16 md:pb-24">
        {posts.length === 0 ? (
          <p className="border-t border-line py-12 text-mute">Nothing published yet. Check back soon.</p>
        ) : (
          <ol className={cn('grid gap-4 sm:gap-5', !rows && 'sm:grid-cols-2 lg:grid-cols-3')}>
            {posts.map((post, i) => (
              <li key={post.id}>
                <Reveal delay={Math.min(i, 4) * 0.05} y={16} className="h-full">
                  <ContentCard
                    link={(props) => <Link to="/writing/$slug" params={{ slug: post.slug }} {...props} />}
                    image={post.cover}
                    fallbackSrc={`/og/writing/${post.slug}`}
                    meta={`${formatDate(post.publishedAt)} / ${post.readingMinutes} min read`}
                    title={post.title}
                    summary={post.excerpt}
                    detail={post.tags.join(' / ')}
                    action="Read article"
                    layout={rows ? 'row' : 'stack'}
                    sizes={
                      rows
                        ? '(min-width: 1360px) 490px, (min-width: 640px) 38vw, 100vw'
                        : '(min-width: 1360px) 420px, (min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw'
                    }
                  />
                </Reveal>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}

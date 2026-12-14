import { useSuspenseQuery } from '@tanstack/react-query'

import { ArticleList } from '@/components/shared/article-list'
import { PageIntro } from '@/components/shared/page-intro'
import { postsQuery } from '@/hooks/api/content'
import { pageHeaderQuery } from '@/hooks/api/site'

export default function Writing() {
  const { data: header } = useSuspenseQuery(pageHeaderQuery('writing'))
  const { data: posts } = useSuspenseQuery(postsQuery())

  return (
    <>
      <PageIntro heading={header.heading} body={header.body} />
      <section className="container-site pb-10 md:pb-14">
        {posts.length === 0 ? (
          <p className="border-t border-line py-12 text-mute">Nothing published yet. Check back soon.</p>
        ) : (
          <ArticleList posts={posts} headingLevel="h2" />
        )}
      </section>
    </>
  )
}

import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'

import { ArticleList } from '@/components/shared/article-list'
import type { PostSummary } from '@/types'

export default function LatestWriting({ posts }: { posts: Array<PostSummary> }) {
  if (posts.length === 0) return null

  return (
    <section className="section-y border-t border-line">
      <div className="container-site">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 md:mb-6">
          <h2 className="section-title font-display">Latest writing</h2>
          <Link to="/writing" className="link-underline inline-flex items-center gap-1.5 text-sm">
            All articles
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
        <ArticleList posts={posts} headingLevel="h3" />
      </div>
    </section>
  )
}

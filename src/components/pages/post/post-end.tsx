import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { CONTACT_CTA } from '@/constants/navigation'
import { formatDate } from '@/lib/format'
import { joinUrl } from '@/lib/seo-front'
import type { Post } from '@/types'

export default function PostEnd({
  post,
  ownerName,
  origin,
}: {
  post: Pick<Post, 'slug' | 'title' | 'publishedAt'>
  ownerName: string
  /** Origin of the front the reader is on, so shares carry that front's address. */
  origin: string
}) {
  const [copyResult, setCopyResult] = useState<{ label: 'Copied' | 'Could not copy' } | null>(null)
  const url = joinUrl(origin, `/writing/${post.slug}`)
  const shareUrl = encodeURIComponent(url)
  const publishedDate = formatDate(post.publishedAt)

  useEffect(() => {
    if (copyResult?.label !== 'Copied') return
    const timer = window.setTimeout(() => setCopyResult(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copyResult])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopyResult({ label: 'Copied' })
    } catch {
      setCopyResult({ label: 'Could not copy' })
    }
  }

  return (
    <footer className="mt-10 border-t border-line pt-6 md:mt-12">
      <div className="flex flex-col gap-4 text-sm text-mute sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <p>Written by {ownerName}</p>
          {publishedDate ? <time dateTime={post.publishedAt ?? undefined}>{publishedDate}</time> : null}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <span>Share</span>
          <a
            aria-label="Share this article on X"
            className="link-static text-ink"
            href={`https://x.com/intent/post?text=${encodeURIComponent(post.title)}&url=${shareUrl}`}
            target="_blank"
            rel="noreferrer"
          >
            X
          </a>
          <a
            aria-label="Share this article on LinkedIn"
            className="link-static text-ink"
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`}
            target="_blank"
            rel="noreferrer"
          >
            LinkedIn
          </a>
          <button type="button" onClick={copyLink} className="link-static cursor-pointer text-ink">
            {copyResult?.label ?? 'Copy link'}
          </button>
          <span aria-live="polite" className="sr-only">{copyResult?.label}</span>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Button asChild variant="outline">
          <Link to="/writing">
            <ArrowLeft aria-hidden="true" />
            All articles
          </Link>
        </Button>
        <Button asChild>
          <Link to="/contact">
            {CONTACT_CTA}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </footer>
  )
}

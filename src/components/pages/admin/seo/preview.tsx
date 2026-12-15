import { imageUrl } from '@/lib/media'
import { SITE_URL } from '@/lib/seo'
import type { ImageAsset } from '@/types'

const host = new URL(SITE_URL).host

/** How a link to this page looks in search results and in a chat preview. */
export function Preview({
  title,
  description,
  path,
  image,
  ogPath,
  address = host,
}: {
  title: string
  description: string
  path: string
  image: ImageAsset | null
  ogPath: string
  address?: string
}) {
  return (
    <div className="grid gap-4 border border-line bg-paper-2 p-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="min-w-0">
        <p className="text-label text-mute">Search result</p>
        <p className="mt-2 truncate text-xs text-mute">
          {address}
          {path === '/' ? '' : path}
        </p>
        <p className="mt-0.5 line-clamp-2 text-lg leading-snug text-cobalt">{title}</p>
        <p className="mt-1 line-clamp-2 text-sm text-ink-2">{description || <span className="text-mute">No description yet.</span>}</p>
      </div>
      <div>
        <p className="text-label text-mute">Share card</p>
        <img
          src={image ? imageUrl(image.src, 480) : ogPath}
          alt=""
          loading="lazy"
          className="mt-2 aspect-[1200/630] w-full border border-line object-cover"
        />
      </div>
    </div>
  )
}

import { MediaImage } from '@/components/shared/media-image'
import { cn } from '@/lib/utils'
import type { Appearance } from '@/lib/appearance'
import type { ImageAsset } from '@/types'

/** Keep the crop identical in the homepage hero and the admin preview. */
export function HeroPortrait({
  image,
  shape,
  className,
  sizes,
  priority,
}: {
  image: ImageAsset
  shape: Appearance['portraitShape']
  className: string
  sizes: string
  priority?: boolean
}) {
  return (
    <div className={cn('relative overflow-hidden', shape === 'circle' && 'rounded-full', className)}>
      <MediaImage image={image} fill priority={priority} sizes={sizes} imgClassName="object-[50%_30%]" />
    </div>
  )
}

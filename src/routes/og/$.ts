import { createFileRoute } from '@tanstack/react-router'

import { siteOrigin } from '@/lib/seo'
import { ROBOTS_NOINDEX, ogCacheControl } from '@/lib/seo-front'
import { hidesWriting, resolveFront } from '@/server/front'
import { renderOgImage } from '@/server/og'
import {
  findAboutContent,
  findContactContent,
  findHomeContent,
  findPageHeader,
  findPostBySlug,
  findProjectBySlug,
  findSettings,
} from '@/server/repository'
import type { ResolvedFront } from '@/server/front'

/** Kicker + title for a share image path, or null for unknown paths. */
async function cardFor(path: Array<string>, front: ResolvedFront): Promise<{ kicker: string; title: string } | null> {
  const [kind, slug] = path
  if (!kind) {
    const home = await findHomeContent(front)
    return { kicker: 'Portfolio', title: home.hero.headline }
  }
  if (kind === 'work' && slug) {
    // A project hidden on this front has no share image there either.
    const result = await findProjectBySlug(slug, front)
    return result ? { kicker: 'Case study', title: result.project.title } : null
  }
  if (kind === 'writing' && slug) {
    if (hidesWriting(front)) return null
    const result = await findPostBySlug(slug)
    return result ? { kicker: 'Article', title: result.post.title } : null
  }
  if (kind === 'page') {
    if (slug === 'about') return { kicker: 'About', title: (await findAboutContent(front)).heading }
    if (slug === 'contact') return { kicker: 'Contact', title: (await findContactContent(front)).heading }
    if (slug === 'work') return { kicker: 'Work', title: (await findPageHeader('work', front)).heading }
    if (slug === 'writing' && !hidesWriting(front)) {
      return { kicker: 'Writing', title: (await findPageHeader('writing', front)).heading }
    }
  }
  return null
}

/**
 * Generated share images: /og, /og/page/{about|contact|work|writing},
 * /og/work/{slug}, /og/writing/{slug}. Cached at the CDN for a day (five minutes on a front).
 */
export const Route = createFileRoute('/og/$')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = (params._splat ?? '').replace(/\.png$/, '').split('/').filter(Boolean)
        const resolved = await resolveFront()
        const front = resolved.info
        const [card, settings] = await Promise.all([cardFor(path, resolved), findSettings(resolved)])
        if (!card) return new Response('Not found', { status: 404 })

        const png = await renderOgImage({
          ...card,
          brand: settings.brandName,
          name: settings.ownerName,
          role: settings.roleTitle,
          domain: new URL(siteOrigin(front)).host,
          appearance: settings.appearance,
        })
        return new Response(new Uint8Array(png), {
          headers: {
            'Content-Type': 'image/png',
            // A day on Main; five minutes on a front, so a change or a front switched off shows soon.
            'Cache-Control': ogCacheControl(front),
            // The pages of a hidden front say noindex; a file needs the header to say the same.
            ...(front.indexable ? {} : { 'X-Robots-Tag': ROBOTS_NOINDEX }),
          },
        })
      },
    },
  },
})

/** The front being edited, as the admin dashboard route puts it in the route context. */
export interface EditingFrontContext {
  front?: string
  frontName?: string
}

/**
 * Shared head/headers for every admin route: never indexed, never cached.
 * While a front other than Main is being edited, its name leads the title.
 */
export const adminHead = (title: string, context?: EditingFrontContext) => ({
  meta: [
    { title: `${context?.front && context.front !== 'main' ? `${context.frontName}: ` : ''}${title} | Esho admin` },
    { name: 'robots', content: 'noindex, nofollow' },
  ],
})

export const adminHeaders = () => ({ 'Cache-Control': 'private, no-store' })

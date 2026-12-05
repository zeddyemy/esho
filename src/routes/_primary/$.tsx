import { createFileRoute, notFound } from '@tanstack/react-router'

/**
 * Catch-all for addresses no other route matches. Raising "not found" here,
 * inside the public layout, keeps the header and footer on the 404 page.
 */
export const Route = createFileRoute('/_primary/$')({
  loader: () => {
    throw notFound()
  },
})

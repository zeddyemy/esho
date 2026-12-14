import { RevealWords } from '@/components/ui/custom/reveal'
import { cn } from '@/lib/utils'

/** Top-of-page heading block for inner pages. Heading animates from first paint. */
export function PageIntro({
  heading,
  body,
  className,
  children,
}: {
  heading: string
  body?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <header className={cn('container-site pt-8 pb-6 md:pt-10 md:pb-8', className)}>
      <h1 className="page-title max-w-4xl font-display">
        <RevealWords text={heading} />
      </h1>
      {body ? (
        <p className="animate-fade-up mt-3 max-w-2xl leading-relaxed text-mute" style={{ animationDelay: '0.25s' }}>
          {body}
        </p>
      ) : null}
      {children}
    </header>
  )
}

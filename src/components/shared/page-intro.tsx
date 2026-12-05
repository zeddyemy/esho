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
    <header className={cn('container-site pt-10 pb-8 md:pt-14 md:pb-10', className)}>
      <h1 className="max-w-5xl font-display text-[clamp(2.5rem,5.5vw,4.5rem)] leading-[1.02]">
        <RevealWords text={heading} />
      </h1>
      {body ? (
        <p className="animate-fade-up mt-4 max-w-2xl text-lg leading-relaxed text-mute" style={{ animationDelay: '0.25s' }}>
          {body}
        </p>
      ) : null}
      {children}
    </header>
  )
}

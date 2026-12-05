import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Reveal } from '@/components/ui/custom/reveal'
import { CONTACT_CTA } from '@/constants/navigation'
import type { CtaContent } from '@/types'

/** Closing prompt: the question on the left, the pitch and button on the right. The footer just below has the email link. */
export default function Cta({ content }: { content: CtaContent }) {
  return (
    <section className="section-y border-t border-line">
      <div className="container-site grid gap-8 md:grid-cols-12 md:items-end md:gap-12">
        <Reveal className="md:col-span-8">
          <h2 className="max-w-4xl font-display text-[clamp(2.25rem,5vw,4rem)] leading-[1.04]">{content.heading}</h2>
        </Reveal>
        <Reveal delay={0.1} className="md:col-span-4">
          <p className="text-lg text-mute">{content.body}</p>
          <Button asChild size="lg" variant="accent" className="group mt-6">
            <Link to="/contact">
              {CONTACT_CTA}
              <ArrowRight />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  )
}

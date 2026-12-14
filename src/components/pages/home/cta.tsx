import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Reveal } from '@/components/ui/custom/reveal'
import { CONTACT_CTA } from '@/constants/navigation'
import type { CtaContent } from '@/types'

/** Closing prompt: heading and pitch beside the contact button. The footer just below has the email link. */
export default function Cta({ content }: { content: CtaContent }) {
  return (
    <section className="section-y border-t border-line">
      <div className="container-site flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-10">
        <Reveal>
          <h2 className="section-title font-display">{content.heading}</h2>
          <p className="mt-2 max-w-2xl text-mute">{content.body}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <Button asChild>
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

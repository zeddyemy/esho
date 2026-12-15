import { Link } from '@tanstack/react-router'
import { ArrowDownToLine, ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { CONTACT_CTA } from '@/constants/navigation'
import { resumeHref } from '@/lib/seo-front'
import type { SiteSettings } from '@/types'

/** Closing row: résumé download (when uploaded and enabled) and the contact CTA. */
export default function ResumeCta({ settings }: { settings: SiteSettings }) {
  const resume = settings.showResume ? settings.resume : null
  return (
    <section className="section-y border-t border-line">
      <div className="container-site flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <h2 className="section-title max-w-2xl font-display">
          {resume ? 'Prefer the one-page version?' : 'Want to work together?'}
        </h2>
        <div className="flex flex-wrap gap-3">
          {resume ? (
            <Button asChild variant="outline">
              <a href={resumeHref(settings.front)} target="_blank" rel="noreferrer">
                <ArrowDownToLine />
                Download résumé
              </a>
            </Button>
          ) : null}
          <Button asChild className="group">
            <Link to="/contact">
              {CONTACT_CTA}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

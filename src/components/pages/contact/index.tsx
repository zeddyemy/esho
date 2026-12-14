import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowUpRight, Mail, MessageCircle, Phone } from 'lucide-react'

import { InquiryForm } from '@/components/shared/inquiry-form'
import { PageIntro } from '@/components/shared/page-intro'
import { SocialLinks } from '@/components/shared/social-links'
import { Separator } from '@/components/ui/separator'
import { contactContentQuery, settingsQuery } from '@/hooks/api/site'
import { isSectionVisible } from '@/lib/sections'
import { cn, formatPhone, telLink, whatsappLink } from '@/lib/utils'
import { SOCIAL_KEYS } from '@/types'

export default function Contact({ type }: { type?: string }) {
  const { data: settings } = useSuspenseQuery(settingsQuery())
  const { data: content } = useSuspenseQuery(contactContentQuery())
  const showForm = isSectionVisible(settings, 'contact.form')
  const showDetails = isSectionVisible(settings, 'contact.details')
  const split = showForm && showDetails

  return (
    <div className={cn('container-site grid gap-y-8 pt-8 pb-12 lg:py-14', split && 'lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-8')}>
      <PageIntro
        heading={content.heading}
        body={content.body}
        className={cn('px-0 py-0 sm:px-0 md:py-0 lg:px-0', split && 'lg:col-span-5 lg:pr-6')}
      />
      {showForm ? (
        <section aria-label="Project enquiry" className={cn('min-w-0', split ? 'lg:col-span-7 lg:row-span-2' : 'max-w-3xl')}>
          <InquiryForm
            projectTypes={content.projectTypes}
            budgets={content.budgets}
            defaultType={type}
            responseNote={content.responseNote}
            email={settings.email}
          />
        </section>
      ) : null}

      {showDetails ? (
        <aside className={cn('flex min-w-0 flex-col gap-5', showForm ? 'lg:col-span-5 lg:pr-10' : 'max-w-lg')}>
          {settings.availability ? (
            <p className="flex items-baseline gap-2.5 text-sm text-ink-2">
              {settings.openToWork ? <span aria-hidden className="size-2 shrink-0 rounded-full bg-cobalt" /> : null}
              {settings.availability}
            </p>
          ) : null}
          <Separator />
          <div className="flex flex-col items-start gap-1">
            <a href={`mailto:${settings.email}`} className="inline-flex max-w-full items-center gap-3 py-2 wrap-anywhere transition-colors hover:text-cobalt">
              <Mail aria-hidden className="size-4 shrink-0 text-mute" />
              {settings.email}
            </a>
            {settings.whatsapp ? (
              <a
                href={whatsappLink(settings.whatsapp, `Hello ${settings.ownerName.split(' ')[0]}, I found you through your website.`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-3 py-2 transition-colors hover:text-cobalt"
              >
                <MessageCircle aria-hidden className="size-4 text-mute" />
                Chat on WhatsApp
                <ArrowUpRight aria-hidden className="size-4 text-mute" />
              </a>
            ) : null}
            {settings.phones.map((phone) => (
              <a key={phone} href={telLink(phone)} className="inline-flex items-center gap-3 py-2 transition-colors hover:text-cobalt">
                <Phone aria-hidden className="size-4 text-mute" />
                {formatPhone(phone)}
              </a>
            ))}
            {settings.location ? <p className="mt-2 text-sm text-mute">{settings.location}</p> : null}
          </div>
          {SOCIAL_KEYS.some((key) => settings.socials[key]) ? (
            <>
              <Separator />
              <SocialLinks socials={settings.socials} className="gap-x-5" />
            </>
          ) : null}
        </aside>
      ) : null}

      {!showForm && !showDetails ? (
        <a href={`mailto:${settings.email}`} className="link-static w-fit max-w-full wrap-anywhere">
          {settings.email}
        </a>
      ) : null}
    </div>
  )
}

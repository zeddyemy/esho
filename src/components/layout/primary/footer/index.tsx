import { Link } from '@tanstack/react-router'

import { SocialLinks } from '@/components/shared/social-links'
import { CONTACT_CTA, visibleNav } from '@/constants/navigation'
import { formatPhone, telLink, whatsappLink } from '@/lib/utils'
import type { SiteSettings } from '@/types'

export default function Footer({ settings }: { settings: SiteSettings }) {
  const year = new Date().getFullYear()
  const links = [...visibleNav(settings), { label: CONTACT_CTA, to: '/contact' as const }]
  const showResume = settings.showResume && settings.resume
  const hasContact = Boolean(settings.email || settings.phones.length || settings.whatsapp || showResume || settings.location)

  return (
    <footer className="border-t border-line">
      <div className="container-site grid gap-10 pt-12 pb-10 md:grid-cols-12 md:gap-8 md:pt-16">
        {/* Kept even when empty, so the link columns stay on the right. */}
        <div className="max-md:empty:hidden md:col-span-6">
          {settings.availability ? <p className="max-w-sm text-ink-2">{settings.availability}</p> : null}
        </div>

        <nav aria-label="Footer" className="md:col-span-2">
          <h2 className="text-sm text-mute">Pages</h2>
          <ul className="mt-4 space-y-2.5">
            {links.map((item) => (
              <li key={item.label}>
                <Link to={item.to} className="link-underline text-ink">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-2">
          <h2 className="text-sm text-mute">Elsewhere</h2>
          <SocialLinks socials={settings.socials} className="mt-4 flex-col gap-y-2.5" linkClassName="text-base text-ink" />
        </div>

        {hasContact ? (
          <div className="md:col-span-2">
            <h2 className="text-sm text-mute">Contact</h2>
            <ul className="mt-4 space-y-2.5 text-ink">
              {settings.email ? (
                <li>
                  <a href={`mailto:${settings.email}`} className="link-underline">
                    Email
                  </a>
                </li>
              ) : null}
              {settings.phones.map((phone) => (
                <li key={phone}>
                  <a href={telLink(phone)} className="link-underline">
                    {formatPhone(phone)}
                  </a>
                </li>
              ))}
              {settings.whatsapp ? (
                <li>
                  <a href={whatsappLink(settings.whatsapp)} target="_blank" rel="noreferrer" className="link-underline">
                    WhatsApp
                  </a>
                </li>
              ) : null}
              {showResume ? (
                <li>
                  <a href="/resume" target="_blank" rel="noreferrer" className="link-underline">
                    Résumé (PDF)
                  </a>
                </li>
              ) : null}
              {settings.location ? <li className="text-mute">{settings.location}</li> : null}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="container-site overflow-x-clip pt-6" aria-hidden>
        <p style={{ fontVariationSettings: "'opsz' 28" }} className="-mb-[0.06em] -ml-[0.075em] font-display text-[26vw] leading-[0.95] tracking-[-0.05em] text-ink select-none md:text-[18vw]">
          {settings.brandName}
        </p>
      </div>

      <div className="border-t border-line">
        <div className="container-site flex flex-col gap-1 py-6 text-sm text-mute md:flex-row md:justify-between">
          <p>
            © {year} {settings.ownerName}
          </p>
          {settings.footerNote ? <p>{settings.footerNote}</p> : null}
        </div>
      </div>
    </footer>
  )
}

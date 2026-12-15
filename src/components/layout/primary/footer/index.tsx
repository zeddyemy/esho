import { Link } from '@tanstack/react-router'

import { Logo } from '@/components/shared/logo'
import { SocialLinks } from '@/components/shared/social-links'
import { CONTACT_CTA, visibleNav } from '@/constants/navigation'
import { resumeHref } from '@/lib/seo-front'
import { cn, formatPhone, telLink, whatsappLink } from '@/lib/utils'
import type { SiteSettings } from '@/types'

export default function Footer({ settings }: { settings: SiteSettings }) {
  const year = new Date().getFullYear()
  const links = [...visibleNav(settings), { label: CONTACT_CTA, to: '/contact' as const }]
  const showResume = settings.showResume && settings.resume
  const hasContact = Boolean(settings.email || settings.phones.length || settings.whatsapp || showResume || settings.location)

  return (
    <footer className="border-t border-line">
      <div className="container-site grid grid-cols-3 gap-x-3 gap-y-7 py-8 text-sm wrap-anywhere md:grid-cols-12 md:gap-5 md:py-10">
        <div className="col-span-full md:col-span-5">
          <Logo settings={settings} />
          {settings.availability ? <p className="mt-3 max-w-xs text-mute">{settings.availability}</p> : null}
        </div>

        <nav aria-label="Footer" className="md:col-span-2">
          <h2 className="text-sm text-mute">Pages</h2>
          <ul className="mt-3 flex flex-col gap-2">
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
          <SocialLinks socials={settings.socials} className="mt-3 flex-col gap-y-2" linkClassName="text-ink" />
        </div>

        {hasContact ? (
          <div className="md:col-span-3">
            <h2 className="text-sm text-mute">Contact</h2>
            <ul className="mt-3 flex flex-col gap-2 text-ink">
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
                  <a href={resumeHref(settings.front)} target="_blank" rel="noreferrer" className="link-underline">
                    Résumé (PDF)
                  </a>
                </li>
              ) : null}
              {settings.location ? <li className="text-mute">{settings.location}</li> : null}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="border-t border-line">
        <div
          className={cn(
            'container-site flex flex-col gap-1 py-5 text-xs text-mute md:flex-row md:justify-between',
            settings.whatsapp && 'max-md:pr-16 md:max-[1400px]:pr-44',
          )}
        >
          <p>
            © {year} {settings.ownerName}
          </p>
          {settings.footerNote ? <p>{settings.footerNote}</p> : null}
        </div>
      </div>
    </footer>
  )
}

import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { Project } from '@/types'

export default function ProjectHeader({ project }: { project: Project }) {
  const facts = [
    { label: 'Role', value: project.role },
    { label: 'Client', value: project.client },
    { label: 'Year', value: String(project.year) },
    { label: 'Focus', value: project.tags.join(', ') },
  ].filter((f) => f.value)

  const hasCover = Boolean(project.cover.src)

  return (
    <header className="container-site pt-8 md:pt-12">
      <Link to="/work" className="group inline-flex items-center gap-2 text-sm text-mute transition-colors hover:text-ink">
        <ArrowLeft className="size-4" />
        All work
      </Link>

      {/* Title and summary on the left, the cover at a modest size on the right, so the page opens on words, not one huge image. */}
      <div className="mt-6 grid gap-8 md:mt-8 lg:grid-cols-12 lg:items-end lg:gap-12">
        <div className={hasCover ? 'lg:col-span-7' : 'lg:col-span-10'}>
          <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] leading-[1.02]">
            <RevealWords text={project.title} />
          </h1>
          <p className="animate-fade-up mt-5 max-w-2xl text-lg leading-relaxed text-ink-2 md:text-xl" style={{ animationDelay: '0.2s' }}>
            {project.summary}
          </p>

          {project.links.length ? (
            <ul className="animate-fade-up mt-6 flex flex-wrap gap-x-6 gap-y-2" style={{ animationDelay: '0.3s' }}>
              {project.links.map((link) => (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noreferrer" className="link-underline group inline-flex items-center gap-1">
                    {link.label}
                    <ArrowUpRight className="size-4 text-mute" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {hasCover ? (
          <div className="lg:col-span-4 lg:col-start-9">
            <div
              className="animate-clip-reveal relative aspect-[3/2] border border-line bg-paper-2 max-lg:max-w-md"
              style={{ animationDelay: '0.2s' }}
            >
              <MediaImage image={project.cover} fill priority sizes="(min-width: 1360px) 410px, (min-width: 1024px) 32vw, (min-width: 480px) 28rem, 100vw" />
            </div>
          </div>
        ) : null}
      </div>

      {/* Rules are drawn per cell: two per row on phones (a lone last fact spans the row), one shared row from md. */}
      <dl className="animate-fade-up mt-8 grid grid-cols-2 border-y border-line md:mt-12 md:flex" style={{ animationDelay: '0.3s' }}>
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="border-line py-4 pr-4 max-md:odd:last:col-span-2 max-md:even:border-l max-md:even:pl-4 max-md:nth-[n+3]:border-t md:flex-1 md:py-5 md:pr-6 md:not-first:border-l md:not-first:pl-6"
          >
            <dt className="text-sm text-mute">{fact.label}</dt>
            <dd className="mt-1">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </header>
  )
}

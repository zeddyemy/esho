import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import { RevealWords } from '@/components/ui/custom/reveal'
import type { Project } from '@/types'

export default function ProjectHeader({ project }: { project: Project }) {
  return (
    <header className="container-site pt-6 md:pt-9">
      <Link to="/work" className="inline-flex items-center gap-2 text-sm text-mute transition-colors hover:text-ink">
        <ArrowLeft className="size-4" />
        All work
      </Link>

      <div className="mt-6 grid grid-cols-[1fr_auto] items-center gap-x-5 border-b border-line pb-7 md:mt-8 md:gap-x-10 md:pb-9">
        <h1 className="page-title min-w-0 font-display">
          <RevealWords text={project.title} />
        </h1>
        {project.cover.src ? (
          <div className="animate-clip-reveal relative size-14 overflow-hidden border border-line md:row-span-3 md:size-32">
            <MediaImage image={project.cover} fill priority sizes="(min-width: 768px) 128px, 56px" />
          </div>
        ) : null}
        <p className="animate-fade-up mt-3 max-w-2xl leading-relaxed text-ink-2 max-md:col-span-2 md:col-start-1 md:text-lg" style={{ animationDelay: '0.2s' }}>
          {project.summary}
        </p>
        {project.links.length ? (
          <ul className="animate-fade-up mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm max-md:col-span-2 md:col-start-1" style={{ animationDelay: '0.3s' }}>
            {project.links.map((link) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noreferrer" className="link-static inline-flex items-center gap-1">
                  {link.label}
                  <ArrowUpRight className="size-4 text-mute" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </header>
  )
}

import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import type { ProjectSummary } from '@/types'

export default function NextProject({ project }: { project: ProjectSummary }) {
  return (
    <section className="container-site">
      <Link
        to="/work/$slug"
        params={{ slug: project.slug }}
        className="group flex items-center gap-4 border-t border-line py-5 md:gap-6 md:py-6"
      >
        {project.cover.src ? (
          <div className="relative size-12 shrink-0 overflow-hidden border border-line md:size-14">
            <MediaImage image={project.cover} fill sizes="56px" />
          </div>
        ) : null}
        <div className="min-w-0 md:w-1/4">
          <p className="text-sm text-mute">Next project</p>
          <h2 className="mt-0.5 font-display text-xl/tight wrap-anywhere transition-colors group-hover:text-cobalt md:text-2xl">
            {project.title}
          </h2>
        </div>
        <p className="hidden max-w-lg flex-1 text-sm/6 text-mute md:line-clamp-2">{project.summary}</p>
        <ArrowRight aria-hidden className="ml-auto size-5 shrink-0 transition-[color,translate] group-hover:text-cobalt motion-ok:group-hover:translate-x-1" />
      </Link>
    </section>
  )
}

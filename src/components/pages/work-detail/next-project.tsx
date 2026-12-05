import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import type { ProjectSummary } from '@/types'

export default function NextProject({ project }: { project: ProjectSummary }) {
  return (
    <section className="border-t border-line">
      <Link to="/work/$slug" params={{ slug: project.slug }} className="group container-site grid items-center gap-8 py-12 md:grid-cols-12 md:py-16">
        <div className="md:col-span-7">
          <p className="text-sm text-mute">Next project</p>
          <h2 className="mt-3 flex items-center gap-4 font-display text-4xl leading-none transition-colors group-hover:text-cobalt md:text-6xl">
            {project.title}
            <ArrowRight className="size-7 shrink-0 transition-transform duration-300 motion-ok:group-hover:translate-x-1 md:size-10" strokeWidth={1.25} />
          </h2>
          <p className="mt-4 max-w-lg text-mute">{project.summary}</p>
        </div>
        <div className="relative aspect-[3/2] overflow-hidden md:col-span-3 md:col-start-10">
          <MediaImage image={project.cover} fill sizes="(min-width: 768px) 24vw, 100vw" imgClassName="motion-ok:group-hover:scale-[1.04]" />
        </div>
      </Link>
    </section>
  )
}

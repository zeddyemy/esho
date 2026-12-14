import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'

import { MediaImage } from '@/components/shared/media-image'
import type { ProjectSummary } from '@/types'

export default function SelectedWork({ projects, total }: { projects: Array<ProjectSummary>; total: number }) {
  if (projects.length === 0) return null

  return (
    <section id="work" className="section-y scroll-mt-20 border-t border-line">
      <div className="container-site">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title font-display">Selected work</h2>
          <Link to="/work" className="link-underline inline-flex items-center gap-1.5 text-sm max-[360px]:text-xs">
            All projects ({total})
            <ArrowUpRight className="size-4" />
          </Link>
        </div>

        <ol className="mt-5 divide-y divide-line border-t border-line md:mt-6">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                to="/work/$slug"
                params={{ slug: project.slug }}
                className="group grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-3 py-5 wrap-anywhere md:grid-cols-[32%_1fr_auto] md:gap-x-8"
              >
                <div className="flex items-center gap-4">
                  {project.cover.src ? (
                    <div className="relative size-12 shrink-0 overflow-hidden border border-line md:size-16">
                      <MediaImage image={project.cover} fill sizes="64px" />
                    </div>
                  ) : null}
                  <div>
                    <h3 className="font-display text-xl/tight transition-colors group-hover:text-cobalt md:text-2xl">
                      {project.title}
                    </h3>
                    <p className="text-meta mt-1 text-mute">{[project.year, ...project.tags.slice(0, 2)].join(' · ')}</p>
                  </div>
                </div>
                <p className="max-w-xl text-sm/6 text-mute max-md:col-span-full max-md:row-start-2 lg:text-base/6">{project.summary}</p>
                <ArrowUpRight
                  aria-hidden
                  className="size-5 text-mute transition-[color,translate] duration-300 motion-ok:group-hover:translate-x-0.5 motion-ok:group-hover:-translate-y-0.5 group-hover:text-cobalt"
                />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

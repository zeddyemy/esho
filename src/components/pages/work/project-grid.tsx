import { Link } from '@tanstack/react-router'

import { ContentCard } from '@/components/shared/content-card'
import { Reveal } from '@/components/ui/custom/reveal'
import type { ProjectSummary } from '@/types'

/**
 * Every project as an equal card, so the whole body of work reads at a
 * glance: four across on wide screens, fewer as the screen narrows, and short rows with
 * a thumbnail on phones.
 */
export default function ProjectGrid({ projects }: { projects: Array<ProjectSummary> }) {
  if (projects.length === 0) {
    return (
      <p className="container-site pb-16 text-mute md:pb-24">
        No projects with this tag yet.{' '}
        <Link to="/work" search={{}} className="link-static text-ink">
          Show all work
        </Link>
      </p>
    )
  }

  return (
    <ul className="container-site grid gap-3 pb-16 sm:grid-cols-2 sm:gap-5 md:pb-24 lg:grid-cols-3 xl:grid-cols-4">
      {projects.map((project, i) => (
        <li key={project.id}>
          <Reveal delay={(i % 4) * 0.05} y={16} className="h-full">
            <ContentCard
              link={(props) => <Link to="/work/$slug" params={{ slug: project.slug }} {...props} />}
              image={project.cover}
              meta={[project.year, project.role].filter(Boolean).join(' / ')}
              title={project.title}
              summary={project.summary}
              detail={project.stack.slice(0, 4).join(' / ')}
              action="View project"
              compactOnPhone
              sizes="(min-width: 1360px) 310px, (min-width: 1280px) 24vw, (min-width: 1024px) 32vw, (min-width: 640px) 48vw, 7rem"
            />
          </Reveal>
        </li>
      ))}
    </ul>
  )
}

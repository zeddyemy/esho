import { Link } from '@tanstack/react-router'

import { ContentCard } from '@/components/shared/content-card'
import { Reveal } from '@/components/ui/custom/reveal'
import type { ProjectSummary } from '@/types'

export default function ProjectGrid({ projects }: { projects: Array<ProjectSummary> }) {
  if (projects.length === 0) {
    return (
      <p className="container-site pb-10 text-mute md:pb-14">
        No projects with this tag yet.{' '}
        <Link to="/work" search={{}} className="link-static text-ink">
          Show all work
        </Link>
      </p>
    )
  }

  return (
    <ul className="container-site grid gap-4 pb-10 md:grid-cols-2 md:pb-14">
      {projects.map((project, i) => (
        <li key={project.id}>
          <Reveal delay={(i % 2) * 0.05} y={16} className="h-full">
            <ContentCard
              link={(props) => <Link to="/work/$slug" params={{ slug: project.slug }} {...props} />}
              image={project.cover}
              meta={[project.year, project.role].filter(Boolean).join(' · ')}
              title={project.title}
              summary={project.summary}
              detail={project.stack.slice(0, 4).join(' / ')}
              layout="compact"
              sizes="56px"
            />
          </Reveal>
        </li>
      ))}
    </ul>
  )
}

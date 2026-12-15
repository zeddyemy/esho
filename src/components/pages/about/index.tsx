import { useSuspenseQuery } from '@tanstack/react-query'

import AboutIntro from './intro'
import ResumeCta from './resume'
import Stack from './stack'
import Story from './story'
import Timeline from './timeline'
import { aboutContentQuery, experiencesQuery, settingsQuery, stackGroupsQuery } from '@/hooks/api/site'
import { isSectionVisible } from '@/lib/sections'
import type { SectionKey } from '@/lib/sections'

export default function About() {
  const { data: settings } = useSuspenseQuery(settingsQuery())
  const { data: about } = useSuspenseQuery(aboutContentQuery())
  const { data: experiences } = useSuspenseQuery(experiencesQuery())
  const { data: stack } = useSuspenseQuery(stackGroupsQuery())

  const show = (key: SectionKey) => isSectionVisible(settings, key)
  const work = show('about.experience') ? experiences.filter((e) => e.kind === 'work') : []
  const education = show('about.education') ? experiences.filter((e) => e.kind === 'education') : []
  const groups = show('about.stack') ? stack : []
  const principles = show('about.principles') ? about.principles : []
  const links = [
    { id: 'approach', label: 'How I work', visible: principles.length },
    { id: 'experience', label: 'Experience', visible: work.length },
    { id: 'education', label: 'Education', visible: education.length },
    { id: 'tools', label: 'Tools', visible: groups.length },
  ].filter((link) => link.visible)

  return (
    <>
      <AboutIntro content={about} links={links} />
      <Story storyHtml={show('about.story') ? about.storyHtml : null} principles={principles} />
      <Timeline work={work} education={education} />
      <Stack groups={groups} heading={about.stackHeading} intro={about.stackIntro} />
      {show('about.closing') ? <ResumeCta settings={settings} /> : null}
    </>
  )
}

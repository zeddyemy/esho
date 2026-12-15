import { useSuspenseQuery } from '@tanstack/react-query'

import { FrontSection } from './front-section'
import { CapabilitiesSection, CtaSection, HeroSection, IntroSection } from './home-sections'
import { AboutSection, ContactSection, PageHeaderSection } from './other-sections'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { adminContentQuery, adminFrontContentQuery } from '@/hooks/api/admin/content'
import { useEditingFront } from '@/hooks/use-editing-front'
import type { ContentTab } from '@/constants/admin-navigation'
import type { AdminContent } from '@/server/functions/admin/content'

type Props = { tab: ContentTab; onTabChange: (tab: ContentTab) => void }

/** Renders each section: straight from `data` on Main, or through FrontSection on a front. */
type Renderer = <TKey extends keyof AdminContent>(key: TKey, render: (value: AdminContent[TKey]) => React.ReactNode) => React.ReactNode

function ContentTabs({ tab, onTabChange, section }: Props & { section: Renderer }) {
  return (
    <Tabs value={tab} onValueChange={(v) => onTabChange(v as ContentTab)}>
      <TabsList className="mb-6 flex h-auto w-full flex-wrap justify-start gap-1 bg-paper-2 p-1">
        <TabsTrigger value="home">Homepage</TabsTrigger>
        <TabsTrigger value="about">About</TabsTrigger>
        <TabsTrigger value="contact">Contact</TabsTrigger>
        <TabsTrigger value="work">Work page</TabsTrigger>
        <TabsTrigger value="writing">Writing page</TabsTrigger>
      </TabsList>
      <TabsContent value="home" className="grid gap-6">
        {section('home.hero', (v) => <HeroSection value={v} />)}
        {section('home.intro', (v) => <IntroSection value={v} />)}
        {section('home.capabilities', (v) => <CapabilitiesSection value={v} />)}
        {section('home.cta', (v) => <CtaSection value={v} />)}
      </TabsContent>
      <TabsContent value="about">{section('about.main', (v) => <AboutSection value={v} />)}</TabsContent>
      <TabsContent value="contact">{section('contact.main', (v) => <ContactSection value={v} />)}</TabsContent>
      <TabsContent value="work">
        {section('work.header', (v) => <PageHeaderSection value={v} contentKey="work.header" title="Work page header" />)}
      </TabsContent>
      <TabsContent value="writing">
        {section('writing.header', (v) => <PageHeaderSection value={v} contentKey="writing.header" title="Writing page header" />)}
      </TabsContent>
    </Tabs>
  )
}

function MainContent(props: Props) {
  const { data } = useSuspenseQuery(adminContentQuery())
  return <ContentTabs {...props} section={(key, render) => render(data[key])} />
}

function FrontContent({ front, ...props }: Props & { front: string }) {
  const { data } = useSuspenseQuery(adminFrontContentQuery(front))
  return (
    <ContentTabs
      {...props}
      section={(key, render) => (
        <FrontSection contentKey={key} main={data.main[key]} own={data.own[key]}>
          {render}
        </FrontSection>
      )}
    />
  )
}

export default function Content(props: Props) {
  const { slug, isMain, name } = useEditingFront()
  return (
    <div className="max-w-4xl">
      <AdminPageHeader
        title="Page content"
        description={
          isMain
            ? 'Edit the words and photos on each page. Each section saves on its own.'
            : `The words and photos on each page of the ${name} front. A section is either the same as Main or customised for this front as a whole.`
        }
      />
      {/* Keyed by front, so every form starts again from the chosen front's values. */}
      {isMain ? <MainContent key="main" {...props} /> : <FrontContent key={slug} front={slug} {...props} />}
    </div>
  )
}

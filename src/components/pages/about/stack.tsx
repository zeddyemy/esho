import AboutSection from './section'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { StackGroup } from '@/types'

export default function Stack({ groups, heading, intro }: { groups: Array<StackGroup>; heading: string; intro: string }) {
  if (groups.length === 0) return null

  return (
    <AboutSection id="tools" title={heading} intro={intro} tinted>
      <Tabs defaultValue={groups[0].id} className="gap-5">
        <TabsList aria-label={heading} className="h-auto! w-full flex-wrap justify-start gap-1.5 bg-transparent p-0">
          {groups.map((group) => (
            <TabsTrigger
              key={group.id}
              value={group.id}
              className="h-auto max-w-full flex-none cursor-pointer px-3 py-2 text-sm whitespace-normal"
            >
              {group.title}
            </TabsTrigger>
          ))}
        </TabsList>
        {groups.map((group) => (
          <TabsContent key={group.id} value={group.id} forceMount className="border-t border-line pt-5 data-[state=inactive]:hidden">
            {group.description ? <p className="mb-4 text-sm/6 text-ink-2">{group.description}</p> : null}
            <ul className="flex flex-wrap gap-2">
              {group.items.map((item) => (
                <li key={item} className="min-w-0 max-w-full">
                  <Badge variant="outline" className="max-w-full rounded-none bg-paper px-3 py-1.5 text-sm font-normal whitespace-normal">
                    {item}
                  </Badge>
                </li>
              ))}
            </ul>
          </TabsContent>
        ))}
      </Tabs>
    </AboutSection>
  )
}

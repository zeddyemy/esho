import {
  BookOpenText,
  Briefcase,
  FileText,
  FolderKanban,
  Globe,
  Inbox,
  Layers,
  LayoutList,
  LayoutDashboard,
  MessageSquareQuote,
  Palette,
  Search,
  Settings,
} from 'lucide-react'
import type { LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

export interface AdminNavItem {
  label: string
  to: LinkProps['to']
  icon: LucideIcon
  /** Exact match for the dashboard so it isn't "active" on every admin page. */
  exact?: boolean
  badge?: 'newInquiries'
}

export interface AdminNavGroup {
  label: string
  items: Array<AdminNavItem>
}

export const adminNav: Array<AdminNavGroup> = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, exact: true },
      { label: 'Enquiries', to: '/admin/inquiries', icon: Inbox, badge: 'newInquiries' },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Projects', to: '/admin/projects', icon: FolderKanban },
      { label: 'Writing', to: '/admin/posts', icon: BookOpenText },
      { label: 'Experience', to: '/admin/experience', icon: Briefcase },
      { label: 'Stack', to: '/admin/stack', icon: Layers },
      { label: 'Testimonials', to: '/admin/testimonials', icon: MessageSquareQuote },
    ],
  },
  {
    label: 'Website',
    items: [
      { label: 'Page content', to: '/admin/content', icon: FileText },
      { label: 'Sections', to: '/admin/sections', icon: LayoutList },
      { label: 'Appearance', to: '/admin/appearance', icon: Palette },
      { label: 'SEO', to: '/admin/seo', icon: Search },
      { label: 'Settings', to: '/admin/settings', icon: Settings },
      { label: 'Fronts', to: '/admin/fronts', icon: Globe },
    ],
  },
]

/** Screens whose content every front shares. */
export const SHARED_SCREENS = [
  '/admin/projects',
  '/admin/posts',
  '/admin/experience',
  '/admin/stack',
  '/admin/testimonials',
  '/admin/fronts',
] as const

/** Screens that edit only the front chosen under "Editing". Everything else is shared or not about a front. */
export const FRONT_SCREENS = ['/admin/content', '/admin/sections', '/admin/appearance', '/admin/seo', '/admin/settings'] as const

/**
 * Library lists where a front chooses what it shows (hide, order, feature).
 * The list says so itself; the item editors under them are shared.
 */
export const FRONT_PLACEMENT_SCREENS = ['/admin/projects', '/admin/experience', '/admin/stack', '/admin/testimonials'] as const

/** Tabs on the Page content screen (kept here so the route file stays tiny). */
export const CONTENT_TABS = ['home', 'about', 'contact', 'work', 'writing'] as const
export type ContentTab = (typeof CONTENT_TABS)[number]

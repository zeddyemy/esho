/**
 * Data access for public content (Supabase, publishable key + RLS).
 *
 * Every function returns app domain types, so server functions, query
 * options and components are unaware of the database. Editable page sections
 * fall back to the seed defaults if a row is missing, so the site never
 * renders an empty section.
 *
 * Settings, page sections and the library lists (projects, experience, tool
 * groups, testimonials) depend on the front (see server/front.ts). Callers may
 * pass the resolved front; without one it is resolved from the request host.
 * Library items are shared; a front only hides, orders and (projects)
 * features them, through `front_items`. Articles are shared by every front.
 *
 * Server-only: import this from `src/server/functions/*` only.
 */
import {
  seedAbout,
  seedContact,
  seedHome,
  seedSettings,
  seedWorkHeader,
  seedWritingHeader,
} from '@/lib/seed/site'
import {
  toExperience,
  toPost,
  toPostSummary,
  toProject,
  toProjectSummary,
  toSettings,
  toStackGroup,
  toTestimonial,
} from '@/server/mappers'
import { mergeSection as section, mergeSettings, pickSections, sectionFronts } from '@/lib/fronts'
import { placeItems } from '@/lib/front-placement'
import { normalizeHiddenSections } from '@/lib/sections'
import { resolveFront } from '@/server/front'
import { renderMarkdown } from '@/server/markdown'
import { getPublicClient, getSessionClient } from '@/server/supabase'
import type { Placement, PlacementKind } from '@/lib/front-placement'
import type { ResolvedFront } from '@/server/front'
import type { Db } from '@/server/supabase'
import type {
  AboutContent,
  ContactContent,
  Experience,
  HomeContent,
  PageHeaderContent,
  Post,
  PostSummary,
  Project,
  ProjectSummary,
  SiteSettings,
  StackGroup,
  Testimonial,
} from '@/types'

function fail(scope: string, error: { message: string }): never {
  throw new Error(`[repository:${scope}] ${error.message}`)
}

const PROJECT_LIST_COLUMNS =
  'id, slug, title, summary, role, client, year, tags, stack, links, metrics, cover, featured, published, sort_order, created_at, updated_at'
const POST_LIST_COLUMNS =
  'id, slug, title, excerpt, cover, tags, reading_minutes, published, published_at, created_at, updated_at'

/**
 * The client that reads a front's own rows. The owner's preview may show a
 * front that is switched off, whose rows row level security hides from the
 * public client, so a previewed front is read with the admin's session (only
 * ever set after the admin session was verified, see server/front-preview.ts).
 */
function clientFor(front: ResolvedFront): Db {
  return front.info.preview ? getSessionClient() : getPublicClient()
}

export async function findSettings(resolved?: ResolvedFront): Promise<SiteSettings> {
  const db = getPublicClient()
  const front = resolved ?? (await resolveFront())
  const [{ data, error }, visibility] = await Promise.all([
    db.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    clientFor(front)
      .from('page_content')
      .select('front, section, data')
      .eq('page', 'site')
      .eq('section', 'visibility')
      .in('front', sectionFronts(front.info.slug)),
  ])
  if (error) fail('settings', error)
  if (visibility.error) fail('settings:visibility', visibility.error)
  const main = data ? toSettings(data) : seedSettings
  return {
    ...mergeSettings(main, front.overrides),
    front: front.info,
    hiddenSections: normalizeHiddenSections(pickSections(visibility.data, front.info.slug).visibility),
  }
}

/** Loads all sections of a page as a { section: data } map: the front's rows over Main's. */
async function findPageSections(page: string, resolved?: ResolvedFront): Promise<Record<string, unknown>> {
  const front = resolved ?? (await resolveFront())
  const { info } = front
  const { data, error } = await clientFor(front)
    .from('page_content')
    .select('front, section, data')
    .eq('page', page)
    .in('front', sectionFronts(info.slug))
  if (error) fail(`page:${page}`, error)
  return pickSections(data, info.slug)
}

export async function findHomeContent(front?: ResolvedFront): Promise<HomeContent> {
  const s = await findPageSections('home', front)
  return {
    hero: section(s.hero, seedHome.hero),
    intro: section(s.intro, seedHome.intro),
    capabilities: section(s.capabilities, seedHome.capabilities),
    cta: section(s.cta, seedHome.cta),
  }
}

export async function findAboutContent(front?: ResolvedFront): Promise<AboutContent & { storyHtml: string }> {
  const s = await findPageSections('about', front)
  const about = section(s.main, seedAbout)
  return { ...about, storyHtml: await renderMarkdown(about.story) }
}

export async function findContactContent(front?: ResolvedFront): Promise<ContactContent> {
  const s = await findPageSections('contact', front)
  return section(s.main, seedContact)
}

export async function findPageHeader(page: 'work' | 'writing', front?: ResolvedFront): Promise<PageHeaderContent> {
  const s = await findPageSections(page, front)
  return section(s.header, page === 'work' ? seedWorkHeader : seedWritingHeader)
}

/* ---------- Placements ---------- */

/**
 * A front's rows for one kind of library item: what it hides, orders and
 * features. Main has none, so Main never queries for them.
 */
export async function findPlacements(front: ResolvedFront, kind: PlacementKind): Promise<Array<Placement>> {
  if (front.info.isMain) return []
  const { data, error } = await clientFor(front)
    .from('front_items')
    .select('kind, item_id, hidden, featured, sort_order')
    .eq('front', front.info.slug)
    .eq('kind', kind)
  if (error) fail(`placements:${kind}`, error)
  return data.map((r) => ({ kind: r.kind, itemId: r.item_id, hidden: r.hidden, featured: r.featured, sortOrder: r.sort_order }))
}

/* ---------- Projects ---------- */

/** Published projects as the front shows them. `featured` filters on the front's own choice. */
export async function findProjects(
  filter: { featured?: boolean } = {},
  resolved?: ResolvedFront,
): Promise<Array<ProjectSummary>> {
  const front = resolved ?? (await resolveFront())
  let query = getPublicClient().from('projects').select(PROJECT_LIST_COLUMNS).eq('published', true).order('sort_order')
  // On a front the featured choice may differ from the project's own, so filter after placing.
  if (filter.featured && front.info.isMain) query = query.eq('featured', true)
  const [{ data, error }, placements] = await Promise.all([query, findPlacements(front, 'project')])
  if (error) fail('projects', error)
  const projects = placeItems(data.map(toProjectSummary), placements, 'project')
  return filter.featured ? projects.filter((p) => p.featured) : projects
}

/** A project hidden on this front does not exist there: null, so its page is a 404. */
export async function findProjectBySlug(
  slug: string,
  resolved?: ResolvedFront,
): Promise<{ project: Project; bodyHtml: string; next: ProjectSummary | null } | null> {
  const front = resolved ?? (await resolveFront())
  const db = getPublicClient()
  const { data: row, error } = await db.from('projects').select('*').eq('slug', slug).eq('published', true).maybeSingle()
  if (error) fail('project', error)
  if (!row) return null

  // Next project in display order on this front, wrapping around to the first.
  const siblings = await findProjects({}, front)
  const index = siblings.findIndex((p) => p.id === row.id)
  if (index === -1 && !front.info.isMain) return null
  const next = siblings.length > 1 ? siblings[(index + 1) % siblings.length] : null

  const project = toProject(row)
  // The front's featured choice, as in its lists.
  if (index !== -1) project.featured = siblings[index].featured
  return { project, bodyHtml: await renderMarkdown(project.body), next }
}

/* ---------- Writing ---------- */

export async function findPosts(filter: { limit?: number } = {}): Promise<Array<PostSummary>> {
  let query = getPublicClient()
    .from('posts')
    .select(POST_LIST_COLUMNS)
    .eq('published', true)
    .order('published_at', { ascending: false })
  if (filter.limit) query = query.limit(filter.limit)
  const { data, error } = await query
  if (error) fail('posts', error)
  return data.map(toPostSummary)
}

export async function findPostBySlug(
  slug: string,
): Promise<{ post: Post; bodyHtml: string; more: Array<PostSummary> } | null> {
  const { data: row, error } = await getPublicClient()
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .eq('published', true)
    .maybeSingle()
  if (error) fail('post', error)
  if (!row) return null

  // The soundtrack rides in `row.cover`; `posts` RLS only returns rows the public may see.
  const post = toPost(row)
  const more = (await findPosts({ limit: 3 })).filter((p) => p.id !== post.id).slice(0, 2)
  return { post, bodyHtml: await renderMarkdown(post.body), more }
}

/* ---------- About ---------- */

export async function findExperiences(resolved?: ResolvedFront): Promise<Array<Experience>> {
  const front = resolved ?? (await resolveFront())
  const [{ data, error }, placements] = await Promise.all([
    getPublicClient().from('experiences').select('*').eq('visible', true).order('sort_order'),
    findPlacements(front, 'experience'),
  ])
  if (error) fail('experiences', error)
  return placeItems(data.map(toExperience), placements, 'experience')
}

export async function findStackGroups(resolved?: ResolvedFront): Promise<Array<StackGroup>> {
  const front = resolved ?? (await resolveFront())
  const [{ data, error }, placements] = await Promise.all([
    getPublicClient().from('stack_groups').select('*').eq('visible', true).order('sort_order'),
    findPlacements(front, 'stack_group'),
  ])
  if (error) fail('stack', error)
  return placeItems(data.map(toStackGroup), placements, 'stack_group')
}

/** RLS already hides testimonials when they are switched off in settings. */
export async function findTestimonials(resolved?: ResolvedFront): Promise<Array<Testimonial>> {
  const front = resolved ?? (await resolveFront())
  const [{ data, error }, placements] = await Promise.all([
    getPublicClient().from('testimonials').select('*').eq('visible', true).order('sort_order'),
    findPlacements(front, 'testimonial'),
  ])
  if (error) fail('testimonials', error)
  return placeItems(data.map(toTestimonial), placements, 'testimonial')
}

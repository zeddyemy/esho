-- Fronts, migration A (expand). See .plans/portfolio-fronts.html in the workspace.
--
-- A front is one presentation of the site, chosen by the request host. "main"
-- is the general site and keeps its data exactly where it is; other fronts
-- store only what differs.
--
-- Safe to run while the previous code is live:
--   * page_content keeps its (page, section) primary key, so the old
--     upsert(onConflict: 'page,section') still works. New rows default to 'main'.
--   * The new page_content read policy is created before the old one is
--     dropped, so anonymous reads never lose access part-way through.
--   * site_settings is not touched.
-- Migration B (0005) swaps the page_content primary key once the new code is live.
--
-- Runs as one transaction: it all applies or none of it does. It needs a brief
-- exclusive lock on page_content and inquiries; if a lock is not free within
-- five seconds it stops with nothing changed, and can simply be run again.

begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- fronts

create table if not exists public.fronts (
  slug text primary key check (slug ~ '^[a-z][a-z0-9-]{1,30}$'),
  name text not null,
  -- e.g. 'swe.esho.dev'; null until a domain is connected. Stored the way the
  -- server compares it: lower case, no scheme, port or leading "www.".
  host text unique check (
    host is null
    or (host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$' and host !~ '^www\.')
  ),
  enabled boolean not null default false,   -- false = only the admin can see it
  indexable boolean not null default false,
  settings jsonb not null default '{}'::jsonb, -- overrides for positioning fields only (see src/lib/front-merge.ts)
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.fronts (slug, name, host, enabled, indexable)
values ('main', 'Main', 'esho.dev', true, true)
on conflict (slug) do nothing;

drop trigger if exists fronts_updated_at on public.fronts;
create trigger fronts_updated_at before update on public.fronts
  for each row execute function private.set_updated_at();

-- Main is the site everyone else sees: it cannot be switched off, renamed
-- (its slug is the key every Main row points at) or deleted. Deleting it would
-- also cascade to all of Main's page content.
create or replace function private.protect_main_front()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.slug = 'main' then
    if tg_op = 'DELETE' then
      raise exception 'The main front cannot be deleted.';
    end if;
    if new.slug <> 'main' or not new.enabled then
      raise exception 'The main front cannot be renamed or switched off.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists fronts_protect_main on public.fronts;
create trigger fronts_protect_main before update or delete on public.fronts
  for each row execute function private.protect_main_front();

-- ---------------------------------------------------------------- page_content.front

alter table public.page_content
  add column if not exists front text not null default 'main'
    references public.fronts (slug) on update cascade on delete cascade;

-- New key alongside the old primary key. Migration B promotes it.
create unique index if not exists page_content_front_page_section_key
  on public.page_content (front, page, section);

-- ---------------------------------------------------------------- front_items

-- Per-front placement of library items (read from phase 3 on).
create table if not exists public.front_items (
  front text not null references public.fronts (slug) on update cascade on delete cascade,
  kind text not null check (kind in ('project', 'experience', 'stack_group', 'testimonial')),
  item_id uuid not null,
  hidden boolean not null default false,
  featured boolean,              -- projects only; null = use the item's value
  sort_order integer,            -- null = use the item's value
  overrides jsonb not null default '{}'::jsonb,
  primary key (front, kind, item_id)
);

-- The delete triggers below look rows up by item, not by front.
create index if not exists front_items_kind_item_idx on public.front_items (kind, item_id);

-- item_id points at one of four tables, so it cannot carry a foreign key.
-- These triggers remove an item's placements when the item is deleted.
-- Security definer so placements always go with the item, whoever deletes it.
create or replace function private.delete_front_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.front_items where kind = tg_argv[0] and item_id = old.id;
  return old;
end;
$$;

drop trigger if exists projects_delete_front_items on public.projects;
create trigger projects_delete_front_items after delete on public.projects
  for each row execute function private.delete_front_items('project');

drop trigger if exists experiences_delete_front_items on public.experiences;
create trigger experiences_delete_front_items after delete on public.experiences
  for each row execute function private.delete_front_items('experience');

drop trigger if exists stack_groups_delete_front_items on public.stack_groups;
create trigger stack_groups_delete_front_items after delete on public.stack_groups
  for each row execute function private.delete_front_items('stack_group');

drop trigger if exists testimonials_delete_front_items on public.testimonials;
create trigger testimonials_delete_front_items after delete on public.testimonials
  for each row execute function private.delete_front_items('testimonial');

-- ---------------------------------------------------------------- inquiries.front

-- Null for messages sent before fronts existed.
alter table public.inquiries
  add column if not exists front text
    references public.fronts (slug) on update cascade on delete set null;

-- ---------------------------------------------------------------- row level security

alter table public.fronts enable row level security;
alter table public.front_items enable row level security;

-- Stated outright, so the API roles get exactly these rights whether or not the
-- project hands new public tables to them by default (that default includes
-- rights such as truncate, which row level security does not cover). The
-- page_content read rule below looks at fronts as the visitor's role, so anon
-- must be able to select from it. Row level security still decides which rows
-- each role sees.
revoke all on public.fronts, public.front_items from anon, authenticated;
grant select on public.fronts, public.front_items to anon, authenticated;
grant insert, update, delete on public.fronts, public.front_items to authenticated;
grant all on public.fronts, public.front_items to service_role;

-- A front that is not enabled is invisible to the public API.
drop policy if exists "read enabled fronts" on public.fronts;
create policy "read enabled fronts" on public.fronts
  for select to anon, authenticated
  using (enabled or (select private.is_admin()));

drop policy if exists "read items of enabled fronts" on public.front_items;
create policy "read items of enabled fronts" on public.front_items
  for select to anon, authenticated
  using (
    exists (select 1 from public.fronts f where f.slug = front_items.front and f.enabled)
    or (select private.is_admin())
  );

-- Create the new page_content read rule before dropping the old one: policies
-- are combined with OR, so there is no moment without public read access.
drop policy if exists "read page content of enabled fronts" on public.page_content;
create policy "read page content of enabled fronts" on public.page_content
  for select to anon, authenticated
  using (
    exists (select 1 from public.fronts f where f.slug = page_content.front and f.enabled)
    or (select private.is_admin())
  );
drop policy if exists "public read page content" on public.page_content;

-- Admin writes, same pattern as 0001_init.sql.
do $$
declare
  t text;
begin
  foreach t in array array['fronts', 'front_items'] loop
    execute format('drop policy if exists "admin insert %1$s" on public.%1$I', t);
    execute format(
      'create policy "admin insert %1$s" on public.%1$I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('drop policy if exists "admin update %1$s" on public.%1$I', t);
    execute format(
      'create policy "admin update %1$s" on public.%1$I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('drop policy if exists "admin delete %1$s" on public.%1$I', t);
    execute format(
      'create policy "admin delete %1$s" on public.%1$I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end;
$$;

commit;

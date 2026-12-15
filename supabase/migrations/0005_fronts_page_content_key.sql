-- Fronts, migration B (contract). See .plans/portfolio-fronts.html in the workspace.
--
-- Migration A left page_content with its old primary key (page, section) so the
-- previous code kept working. Now that every writer uses (front, page, section),
-- that old key is the one thing stopping a front from having its own copy of a
-- section Main also has. This swaps the primary key to the unique index
-- migration A created.
--
-- Runs as one transaction with a short lock timeout, and does nothing when run
-- a second time (promoting the index renames it, so the check below fails).

begin;
set local lock_timeout = '5s';

do $$
begin
  if exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'page_content_front_page_section_key'
  ) then
    alter table public.page_content drop constraint page_content_pkey;
    alter table public.page_content
      add constraint page_content_pkey primary key using index page_content_front_page_section_key;
  end if;
end;
$$;

commit;

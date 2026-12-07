-- Candidate SQL; validate in isolated development before migration.
begin;
create table public.homepage_versions (
 id uuid primary key default gen_random_uuid(),
 locale text not null check(locale in ('en','bn','hi')),
 content jsonb not null check(jsonb_typeof(content)='object' and content->>'schemaVersion'='1' and jsonb_typeof(content->'sections')='array' and octet_length(content::text)<=262144),
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(locale,id)
);
create table public.homepage_publications (
 locale text primary key check(locale in ('en','bn','hi')),
 version_id uuid not null,
 published_at timestamptz not null default clock_timestamp(),
 foreign key(locale,version_id) references public.homepage_versions(locale,id)
);
create table private.homepage_publication_audit (
 id bigint generated always as identity primary key,
 locale text not null,
 old_version_id uuid,
 new_version_id uuid not null,
 actor_id uuid not null,
 occurred_at timestamptz not null default clock_timestamp()
);
alter table public.homepage_versions enable row level security;
alter table public.homepage_publications enable row level security;
alter table private.homepage_publication_audit enable row level security;
revoke all on public.homepage_versions,public.homepage_publications,private.homepage_publication_audit from public,anon,authenticated;
grant select on public.homepage_publications,public.homepage_versions to anon,authenticated;
create policy homepage_publication_read on public.homepage_publications for select to anon,authenticated using(true);
create policy homepage_published_version_read on public.homepage_versions for select to anon,authenticated using(
 exists(select 1 from public.homepage_publications p where p.locale=homepage_versions.locale and p.version_id=homepage_versions.id)
);
-- Staff can read immutable draft/history versions, but not alter them directly.
create policy homepage_staff_history_read on public.homepage_versions for select to authenticated using(
 (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role in ('admin','super_admin'))
);
-- Published content is public in its entirety. Do not include secrets or
-- unpublished campaign details in a published version; display scheduling
-- controls visibility, not confidentiality.
-- Writes deliberately remain closed until validated publication RPCs exist.
commit;

-- Candidate only. Requires course-commercial-foundation.sql.
-- Does not replace existing batch-based academic permissions.
begin;
create table public.learning_entitlements (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete restrict,
 course_id uuid references public.courses(id) on delete restrict,
 series_id uuid references public.test_series(id) on delete restrict,
 source text not null check(source in ('free','complimentary','purchase')),
 source_ref uuid not null,
 starts_at timestamptz not null default now(),
 ends_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 check(num_nonnulls(course_id,series_id)=1),
 check(ends_at is null or ends_at>starts_at),
 check(revoked_at is null or revoked_at>=created_at)
);
create unique index learning_entitlement_course_source on public.learning_entitlements(student_id,course_id,source,source_ref) where course_id is not null;
create unique index learning_entitlement_series_source on public.learning_entitlements(student_id,series_id,source,source_ref) where series_id is not null;
create index learning_entitlement_lookup on public.learning_entitlements(student_id,course_id,series_id) where revoked_at is null;
alter table public.learning_entitlements enable row level security;
revoke all on public.learning_entitlements from public,anon,authenticated;
grant select on public.learning_entitlements to authenticated;
create policy learning_entitlement_read_self on public.learning_entitlements for select to authenticated using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status='active')
);
create table private.learning_entitlement_audit (
 id bigint generated always as identity primary key,
 entitlement_id uuid not null references public.learning_entitlements(id),
 actor_id uuid,
 action text not null check(action in ('grant','revoke')),
 reason text not null check(char_length(reason) between 1 and 500),
 created_at timestamptz not null default now()
);
alter table private.learning_entitlement_audit enable row level security;
revoke all on private.learning_entitlement_audit from public,anon,authenticated;
-- An entitlement is not a batch enrollment. Existing assessment and materials
-- policies must be updated and tested before any paid product is activated.
-- No public grant/revoke API or payment creation is enabled here.
commit;

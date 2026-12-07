-- Unapplied candidate; issuance intentionally disabled until completion criteria
-- and approval workflow have been implemented and verified.
begin;
create table public.learning_certificates (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete restrict,
 course_id uuid references public.courses(id) on delete restrict,
 series_id uuid references public.test_series(id) on delete restrict,
 recipient_name text not null check(char_length(trim(recipient_name)) between 1 and 100),
 resource_title text not null check(char_length(trim(resource_title)) between 1 and 200),
 criteria_version text not null check(char_length(criteria_version) between 1 and 80),
 issued_by uuid not null references public.profiles(id) on delete restrict,
 issued_at timestamptz not null default now(),
 revoked_at timestamptz,
 check(num_nonnulls(course_id,series_id)=1),
 check(revoked_at is null or revoked_at>=issued_at)
);
create unique index certificate_active_course on public.learning_certificates(student_id,course_id) where course_id is not null and revoked_at is null;
create unique index certificate_active_series on public.learning_certificates(student_id,series_id) where series_id is not null and revoked_at is null;
alter table public.learning_certificates enable row level security;
revoke all on public.learning_certificates from public,anon,authenticated;
grant select on public.learning_certificates to authenticated;
create policy certificate_owner_read on public.learning_certificates for select to authenticated using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role='student'));
-- Verification is intentionally private until the public disclosure policy
-- has been approved. Do not expose recipient identity by certificate ID.
create function private.certificate_is_valid(p_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.learning_certificates c where c.id=p_id and c.revoked_at is null and c.issued_at<=statement_timestamp())
$$;
revoke all on function private.certificate_is_valid(uuid) from public,anon,authenticated,service_role;
commit;

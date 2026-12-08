-- Candidate only; requires test-series-management and individual-test-commercial.
-- Independent enrollment must NEVER create a course/batch enrollment.
begin;
create table public.test_series_enrollments(
 series_id uuid not null references public.test_series(id),
 student_id uuid not null references public.profiles(id),
 enrolled_at timestamptz not null default now(),
 primary key(series_id,student_id)
);
create index test_series_enrollment_student_idx on public.test_series_enrollments(student_id,series_id);
alter table public.test_series_enrollments enable row level security;
revoke all on public.test_series_enrollments from public,anon,authenticated;
grant select on public.test_series_enrollments to authenticated;
create policy series_enrollment_own on public.test_series_enrollments for select to authenticated using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status='active')
);
-- Metadata only. No assessment questions, keys or course content.
create function public.independent_free_series_catalog(p_after uuid default null)
returns table(id uuid,title text,description text,enrolled boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select s.id,s.title,s.description,exists(select 1 from public.test_series_enrollments e where e.series_id=s.id and e.student_id=auth.uid())
 from public.test_series s where s.lifecycle='published' and s.access_model='free'
 and exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free')
 and (p_after is null or s.id>p_after) order by s.id limit 51;
end $$;
create function public.enroll_independent_free_series(p_series uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype;
begin
 select p.id into actor from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active' for share;
 if actor is null then return 'unavailable';end if;
 select * into s from public.test_series where id=p_series and lifecycle='published' and access_model='free' for share;
 if not found then return 'unavailable';end if;
 if not exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free') then return 'unavailable';end if;
 insert into public.test_series_enrollments(series_id,student_id) values(s.id,actor) on conflict do nothing;
 return 'enrolled';
end $$;
-- Only an internal predicate; do NOT broaden the existing batch authorization function.
create function private.has_independent_free_test_access(p_assessment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assessments a join public.test_series s on s.id=a.series_id and s.batch_id=a.batch_id
 join public.test_series_enrollments e on e.series_id=s.id
 join public.profiles p on p.id=e.student_id
 where a.id=p_assessment and a.published and a.access_model='free' and s.lifecycle='published' and s.access_model='free'
 and p.id=auth.uid() and p.role='student' and p.status='active')
$$;
revoke all on function public.independent_free_series_catalog(uuid),public.enroll_independent_free_series(uuid),private.has_independent_free_test_access(uuid) from public,anon,authenticated;
-- No grants or exam access changes in this candidate.
-- Before exposing enrollment: extend exam-specific RLS and start/save/submit/expiry/results RPCs consistently.
-- Never expose course materials, classes, assignments, other series, or batch membership through this entitlement.
-- Premium access, admission limits, explicit public visibility and verified-email/device checks require separate review.
commit;

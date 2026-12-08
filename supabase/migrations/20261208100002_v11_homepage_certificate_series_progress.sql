-- Candidate SQL; validate in isolated development before migration.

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

-- Candidate only. Requires homepage-cms-foundation.sql.
-- Trusted server must validate content using parseHomepageContent before saving.

create function public.sb_save_homepage_draft(p_actor uuid,p_locale text,p_content jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
 perform 1 from public.profiles where id=p_actor and status='active' and role in ('admin','super_admin') for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_locale is null or p_locale not in ('en','bn','hi') or p_content is null
 or jsonb_typeof(p_content)<>'object' or p_content->>'schemaVersion' is distinct from '1'
 or jsonb_typeof(p_content->'sections') is distinct from 'array'
 or octet_length(p_content::text)>262144 then raise exception 'Invalid content' using errcode='22023';end if;
 if jsonb_array_length(p_content->'sections')>40 then raise exception 'Too many sections' using errcode='22023';end if;
 insert into public.homepage_versions(locale,content,created_by) values(p_locale,p_content,p_actor) returning id into v_id;
 return v_id;
end;$$;
create function public.sb_publish_homepage(p_actor uuid,p_locale text,p_version uuid,p_expected_version uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare previous uuid;
begin
 perform 1 from public.profiles where id=p_actor and status='active' and role in ('admin','super_admin') for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_locale is null or p_locale not in ('en','bn','hi') or p_version is null then return false;end if;
 -- Serialize publication per locale, including first publication.
 perform pg_advisory_xact_lock(hashtextextended('sb-homepage:'||p_locale,0));
 select version_id into previous from public.homepage_publications where locale=p_locale;
 if previous is distinct from p_expected_version then return false;end if;
 if not exists(select 1 from public.homepage_versions where id=p_version and locale=p_locale) then return false;end if;
 if previous=p_version then return true;end if;
 insert into public.homepage_publications(locale,version_id,published_at) values(p_locale,p_version,clock_timestamp())
 on conflict(locale) do update set version_id=excluded.version_id,published_at=excluded.published_at;
 insert into private.homepage_publication_audit(locale,old_version_id,new_version_id,actor_id) values(p_locale,previous,p_version,p_actor);
 return true;
end;$$;
revoke all on function public.sb_save_homepage_draft(uuid,text,jsonb),public.sb_publish_homepage(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.sb_save_homepage_draft(uuid,text,jsonb),public.sb_publish_homepage(uuid,text,uuid,uuid) to service_role;
grant select,insert on public.homepage_versions to service_role;
grant select,insert,update on public.homepage_publications to service_role;
grant usage on schema private to service_role;
grant insert on private.homepage_publication_audit to service_role;
grant usage on sequence private.homepage_publication_audit_id_seq to service_role;
-- Trusted server must derive p_actor from verified identity, require AAL2,
-- validate the selected version again before publish (including rollback).
-- Service credentials must never reach a browser. No client writes granted.

-- Unapplied candidate; issuance intentionally disabled until completion criteria
-- and approval workflow have been implemented and verified.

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

-- Candidate only; after independent-exam-access.sql.

create function public.my_free_series_progress(p_after uuid default null)
returns table(id uuid,title text,total_tests bigint,submitted bigint,in_progress bigint,upcoming bigint,available bigint,missed bigint,graded bigint,earned bigint,maximum bigint)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not exists(select 1 from public.profiles p where p.id=actor and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query
 with selected as (
 select s.id,s.title from public.test_series s join public.test_series_enrollments e on e.series_id=s.id and e.student_id=actor
 where s.lifecycle='published' and s.access_model='free' and (p_after is null or s.id>p_after) order by s.id limit 51
 ), tests as (
 select a.id,a.series_id,a.opens_at,a.closes_at,a.results_released_at,t.id as attempt_id,t.deadline,t.submitted_at,t.score
 from selected s join public.assessments a on a.series_id=s.id
 left join public.assessment_attempts t on t.assessment_id=a.id and t.student_id=actor
 where private.has_independent_free_test_access(a.id)
 )
 select s.id,s.title,count(t.id),
 count(t.id) filter(where t.submitted_at is not null),
 count(t.id) filter(where t.attempt_id is not null and t.submitted_at is null),
 count(t.id) filter(where t.attempt_id is null and now()<t.opens_at),
 count(t.id) filter(where t.attempt_id is null and now()>=t.opens_at and now()<t.closes_at),
 count(t.id) filter(where t.attempt_id is null and now()>=t.closes_at),
 count(t.id) filter(where t.submitted_at is not null and t.results_released_at is not null and t.score is not null),
 coalesce(sum(t.score) filter(where t.submitted_at is not null and t.results_released_at is not null and t.score is not null),0)::bigint,
 coalesce(sum(case when t.submitted_at is not null and t.results_released_at is not null and t.score is not null then (select sum(q.marks) from public.assessment_questions q where q.assessment_id=t.id) else 0 end),0)::bigint
 from selected s left join tests t on t.series_id=s.id group by s.id,s.title order by s.id;
end $$;
revoke all on function public.my_free_series_progress(uuid) from public,anon,authenticated;
-- Grant only after independent enrollment and access security tests pass.
-- In-progress includes expired attempts awaiting finalization; UI must say so.
-- Score totals cover released, graded submissions only, never unpublished marks.

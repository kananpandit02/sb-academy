-- Candidate only; after independent-exam-access.sql.
begin;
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
commit;

-- Candidate only; no execute grant until isolated authorization tests pass.
begin;
create function public.educator_batch_students(p_batch uuid,p_after uuid default null)
returns table(student_id uuid,display_name text,enrolled_at timestamptz,released_results bigint,earned_marks bigint,possible_marks numeric)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id
 where b.id=p_batch and ce.educator_id=actor for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 return query
 with roster as (
 select e.student_id,p.display_name::text as name,e.created_at
 from public.enrollments e join public.profiles p on p.id=e.student_id
 where e.batch_id=p_batch and e.status='approved' and p.role='student' and p.status='active'
 and (p_after is null or e.student_id>p_after)
 order by e.student_id limit 51
 ), totals as (
 select a.id,sum(q.marks)::bigint as maximum
 from public.assessments a join public.assessment_questions q on q.assessment_id=a.id
 where a.batch_id=p_batch and a.published and a.results_released_at is not null group by a.id
 ), stats as (
 select t.student_id,count(*) as completed,sum(t.score)::bigint as earned,sum(x.maximum) as possible
 from public.assessment_attempts t join totals x on x.id=t.assessment_id join roster r on r.student_id=t.student_id
 where t.submitted_at is not null and t.score is not null and x.maximum>0
 group by t.student_id
 )
 select r.student_id,r.name,r.created_at,coalesce(s.completed,0::bigint),s.earned,s.possible
 from roster r left join stats s on s.student_id=r.student_id order by r.student_id;
end $$;
revoke all on function public.educator_batch_students(uuid,uuid) from public,anon,authenticated;
-- Only names, enrollment dates and released marks; no email, phone, or private identity fields.
-- Do not enable before testing role, MFA, cross-batch isolation and device policy integration.
commit;

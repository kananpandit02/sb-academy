-- Candidate after manual grading. No grants until admitted-session enforcement and tests.
begin;
alter table private.advanced_exams add column results_released_at timestamptz;
create table private.advanced_exam_result_audit(exam_id uuid primary key references private.advanced_exams(id), educator_id uuid not null references public.profiles(id), released_at timestamptz not null);
alter table private.advanced_exam_result_audit enable row level security;
revoke all on private.advanced_exam_result_audit from public,anon,authenticated;
create function public.release_advanced_exam_results(p_exam uuid,p_confirmed boolean) returns text language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_exam for update;
 if not found or not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if e.results_released_at is not null then return 'released';end if;
 if p_confirmed is distinct from true or e.lifecycle<>'published' or clock_timestamp()<e.closes_at then return 'invalid';end if;
 if not exists(select 1 from private.advanced_exam_attempts t where t.exam_id=e.id) then return 'incomplete';end if;
 if exists(select 1 from private.advanced_exam_attempts t where t.exam_id=e.id and (t.submitted_at is null or t.score is null or exists(select 1 from private.advanced_exam_answers a where a.attempt_id=t.id and a.marks is null))) then return 'incomplete';end if;
 update private.advanced_exams set results_released_at=clock_timestamp() where id=e.id returning results_released_at into e.results_released_at;
 insert into private.advanced_exam_result_audit values(e.id,auth.uid(),e.results_released_at);
 return 'released';
end $$;
create function public.my_advanced_results(p_after uuid default null) returns table(id uuid,exam_id uuid,title text,score numeric,maximum numeric,released_at timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id,e.id,e.title,t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),e.results_released_at
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.has_admitted_session() and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null and (p_after is null or t.id>p_after) order by t.id limit 51
$$;
create function public.my_advanced_scorecard(p_attempt uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'exam_id',e.id,'series_id',e.series_id,'title',e.title,'score',t.score,'questions',coalesce((select jsonb_agg(jsonb_build_object('position',q.position,'maximum',q.marks,'awarded',a.marks,'feedback',a.grading_feedback) order by q.position) from private.advanced_exam_answers a join private.advanced_exam_questions q on q.id=a.question_id and q.exam_id=e.id where a.attempt_id=t.id),'[]'::jsonb))
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.has_admitted_session() and t.id=p_attempt and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null
$$;
create function public.advanced_exam_statistics(p_exam uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_exam;
 if not found or not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 return (select jsonb_build_object('attempts',count(*),'submitted',count(*) filter(where submitted_at is not null),'graded',count(score),'average',round(avg(score),2),'maximum',(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),'released',e.results_released_at is not null) from private.advanced_exam_attempts where exam_id=e.id);
end $$;
-- Private rank only: no names, IDs or other students' scores returned.
-- One attempt per student; score-only competition ranking with shared ties.
create function public.my_advanced_exam_rank(p_exam uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare own_score numeric;
begin
 if private.has_admitted_session() is distinct from true or not private.can_access_advanced_free_exam(p_exam) or not exists(select 1 from private.advanced_exams e where e.id=p_exam and e.results_released_at is not null) then return null;end if;
 select t.score into own_score from private.advanced_exam_attempts t where t.exam_id=p_exam and t.student_id=auth.uid() and t.submitted_at is not null;
 if own_score is null then return null;end if;
 return (select jsonb_build_object('rank',1+count(*) filter(where t.score>own_score),'participants',count(*)) from private.advanced_exam_attempts t where t.exam_id=p_exam and t.submitted_at is not null and t.score is not null);
end $$;
revoke all on function public.release_advanced_exam_results(uuid,boolean),public.my_advanced_results(uuid),public.my_advanced_scorecard(uuid),public.advanced_exam_statistics(uuid),public.my_advanced_exam_rank(uuid) from public,anon,authenticated,service_role;
-- Private exam rank pilot only; staff test exclusion must be integrated before activation.
-- Later release must freeze ranking eligibility and prevent grade edits after publication.
commit;

-- Scoped private results and ranking activation candidate. No public leaderboard or attachment grants.
create or replace function public.my_advanced_results(p_after uuid default null) returns table(id uuid,exam_id uuid,title text,score numeric,maximum numeric,released_at timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id,e.id,e.title,t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),e.results_released_at
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.exam_auth_session() is not null and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null and (p_after is null or t.id>p_after) order by t.id limit 51
$$;

create or replace function public.my_advanced_scorecard(p_attempt uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'exam_id',e.id,'series_id',e.series_id,'title',e.title,'score',t.score,'questions',coalesce((select jsonb_agg(jsonb_build_object('position',q.position,'maximum',q.marks,'awarded',a.marks,'feedback',a.grading_feedback) order by q.position) from private.advanced_exam_answers a join private.advanced_exam_questions q on q.id=a.question_id and q.exam_id=e.id where a.attempt_id=t.id),'[]'::jsonb))
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.exam_auth_session() is not null and t.id=p_attempt and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null
$$;

create or replace function public.advanced_exam_statistics(p_exam uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 perform private.exam_auth_session();
 perform private.require_academic_educator();
 select * into e from private.advanced_exams where id=p_exam;
 if not found or not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 return (select jsonb_build_object('attempts',count(*),'submitted',count(*) filter(where submitted_at is not null),'graded',count(score),'average',round(avg(score),2),'maximum',(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),'released',e.results_released_at is not null) from private.advanced_exam_attempts where exam_id=e.id);
end $$;

create or replace function public.release_advanced_exam_results(p_exam uuid,p_confirmed boolean) returns text language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 perform private.exam_auth_session();
 perform private.require_academic_educator();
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

create or replace function public.my_advanced_scope_rank(p_exam uuid,p_scope text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e private.advanced_exams%rowtype; result jsonb;
begin
 if private.exam_auth_session() is null or p_scope is null or p_scope not in ('exam','series','batch','academy','week','month','improvement') or not private.can_access_advanced_free_exam(p_exam) then return null;end if;
 select * into e from private.advanced_exams where id=p_exam and results_released_at is not null;
 if not found or not exists(select 1 from private.advanced_rank_snapshots s where s.exam_id=e.id and s.student_id=auth.uid()) then return null;end if;
 with eligible as (
 select s.*,x.batch_id,x.series_id from private.advanced_rank_snapshots s join private.advanced_exams x on x.id=s.exam_id
 where case p_scope when 'exam' then x.id=e.id when 'series' then e.series_id is not null and x.series_id=e.series_id when 'batch' then x.batch_id=e.batch_id when 'week' then date_trunc('week',s.released_at at time zone 'Asia/Kolkata')=date_trunc('week',e.results_released_at at time zone 'Asia/Kolkata') when 'month' then date_trunc('month',s.released_at at time zone 'Asia/Kolkata')=date_trunc('month',e.results_released_at at time zone 'Asia/Kolkata') when 'improvement' then x.batch_id=e.batch_id else true end
 ), metrics as (
 select student_id,count(*) as exams,case when p_scope='improvement' then round((array_agg(score*100/maximum order by released_at desc,exam_id desc))[1]-(array_agg(score*100/maximum order by released_at,exam_id))[1],4) else round(sum(score)*100/sum(maximum),4) end as metric
 from eligible group by student_id having p_scope<>'improvement' or count(*)>=2
 ), ranked as (select student_id,exams,rank() over(order by metric desc) as position,count(*) over() as participants from metrics)
 select jsonb_build_object('rank',position,'participants',participants,'exams',exams) into result from ranked where student_id=auth.uid();
 return result;
end $$;

create or replace function public.my_advanced_subject_rank(p_exam uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare subject_code text; result jsonb;
begin
 if private.exam_auth_session() is null or not private.can_access_advanced_free_exam(p_exam) or not exists(select 1 from private.advanced_rank_snapshots s where s.exam_id=p_exam and s.student_id=auth.uid()) then return null;end if;
 select subject into subject_code from private.advanced_exam_subjects where exam_id=p_exam;
 if not found then return null;end if;
 with metrics as (select s.student_id,round(sum(s.score)*100/sum(s.maximum),4) metric,count(*) exams from private.advanced_rank_snapshots s join private.advanced_exam_subjects m on m.exam_id=s.exam_id where m.subject=subject_code group by s.student_id),
 ranked as(select student_id,exams,rank() over(order by metric desc) as position,count(*) over() as participants from metrics)
 select jsonb_build_object('rank',position,'participants',participants,'exams',exams) into result from ranked where student_id=auth.uid();
 return result;
end $$;

create or replace function public.my_advanced_series_performance(p_series uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if private.exam_auth_session() is null or auth.uid() is null then return null;end if;
 with eligible as (
 select e.id,e.results_released_at,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id) as maximum
 from private.advanced_exams e where e.series_id=p_series and e.lifecycle='published' and private.can_access_advanced_free_exam(e.id)
 ), own as (
 select e.*,t.score,t.submitted_at from eligible e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 )
 select jsonb_build_object('tests',count(*),'submitted',count(*) filter(where submitted_at is not null),'released',count(*) filter(where results_released_at is not null and score is not null),'earned',coalesce(sum(score) filter(where results_released_at is not null and score is not null),0),'maximum',coalesce(sum(maximum) filter(where results_released_at is not null and score is not null),0)) into result from own having count(*)>0;
 return result;
end $$;
revoke all on function public.my_advanced_results(uuid),
 public.my_advanced_scorecard(uuid),
 public.advanced_exam_statistics(uuid),
 public.release_advanced_exam_results(uuid,boolean),
 public.my_advanced_exam_rank(uuid),
 public.my_advanced_scope_rank(uuid,text),
 public.my_advanced_subject_rank(uuid),
 public.my_advanced_series_performance(uuid) from public,anon,authenticated;
grant execute on function public.my_advanced_results(uuid),
 public.my_advanced_scorecard(uuid),
 public.advanced_exam_statistics(uuid),
 public.release_advanced_exam_results(uuid,boolean),
 public.my_advanced_exam_rank(uuid),
 public.my_advanced_scope_rank(uuid,text),
 public.my_advanced_subject_rank(uuid),
 public.my_advanced_series_performance(uuid) to authenticated;

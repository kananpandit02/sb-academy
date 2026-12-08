-- Candidate after ranking snapshots. No grants.
begin;
create function public.my_advanced_series_performance(p_series uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if private.has_admitted_session() is distinct from true or auth.uid() is null then return null;end if;
 with eligible as (
 select e.id,e.results_released_at,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id) as maximum
 from private.advanced_exams e where e.series_id=p_series and e.lifecycle='published' and private.can_access_advanced_free_exam(e.id)
 ), own as (
 select e.*,t.score,t.submitted_at from eligible e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 )
 select jsonb_build_object('tests',count(*),'submitted',count(*) filter(where submitted_at is not null),'released',count(*) filter(where results_released_at is not null and score is not null),'earned',coalesce(sum(score) filter(where results_released_at is not null and score is not null),0),'maximum',coalesce(sum(maximum) filter(where results_released_at is not null and score is not null),0)) into result from own having count(*)>0;
 return result;
end $$;
-- One reviewed subject per exam; freeze mapping before publication of results.
create table private.advanced_exam_subjects(exam_id uuid primary key references private.advanced_exams(id),subject text not null check(subject~'^[a-z][a-z0-9-]{0,63}$'));
alter table private.advanced_exam_subjects enable row level security;
revoke all on private.advanced_exam_subjects from public,anon,authenticated;
create function private.guard_advanced_subject() returns trigger language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if tg_op='UPDATE' and new.exam_id<>old.exam_id then raise exception 'Immutable exam ID';end if;
 e:=case when tg_op='DELETE' then old.exam_id else new.exam_id end;
 perform 1 from private.advanced_exams x where x.id=e and x.results_released_at is null for update;
 if not found then raise exception 'Subject frozen';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger advanced_subject_guard before insert or update or delete on private.advanced_exam_subjects for each row execute function private.guard_advanced_subject();
create function public.my_advanced_subject_rank(p_exam uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare subject_code text; result jsonb;
begin
 if private.has_admitted_session() is distinct from true or not private.can_access_advanced_free_exam(p_exam) or not exists(select 1 from private.advanced_rank_snapshots s where s.exam_id=p_exam and s.student_id=auth.uid()) then return null;end if;
 select subject into subject_code from private.advanced_exam_subjects where exam_id=p_exam;
 if not found then return null;end if;
 with metrics as (select s.student_id,round(sum(s.score)*100/sum(s.maximum),4) metric,count(*) exams from private.advanced_rank_snapshots s join private.advanced_exam_subjects m on m.exam_id=s.exam_id where m.subject=subject_code group by s.student_id),
 ranked as(select student_id,exams,rank() over(order by metric desc) as position,count(*) over() as participants from metrics)
 select jsonb_build_object('rank',position,'participants',participants,'exams',exams) into result from ranked where student_id=auth.uid();
 return result;
end $$;
revoke all on function public.my_advanced_series_performance(uuid),private.guard_advanced_subject(),public.my_advanced_subject_rank(uuid) from public,anon,authenticated,service_role;
-- Subject assignments remain trusted manual configuration until admin workflow exists.
commit;

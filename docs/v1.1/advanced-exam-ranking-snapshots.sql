-- Candidate after advanced-exam-results. No execution grants.
begin;
-- Explicit reviewed eligibility, default exclusion. Do not infer staff identity from current role.
create table private.advanced_rank_eligibility(student_id uuid primary key references public.profiles(id),approved boolean not null default false,reviewed_by uuid not null references public.profiles(id),reviewed_at timestamptz not null default now());
create table private.advanced_rank_snapshots(exam_id uuid not null references private.advanced_exams(id),student_id uuid not null references public.profiles(id),score numeric not null,maximum numeric not null check(maximum>0),released_at timestamptz not null,primary key(exam_id,student_id));
alter table private.advanced_rank_eligibility enable row level security;
alter table private.advanced_rank_snapshots enable row level security;
revoke all on private.advanced_rank_eligibility,private.advanced_rank_snapshots from public,anon,authenticated;
create index advanced_rank_student_idx on private.advanced_rank_snapshots(student_id,exam_id);
create function private.snapshot_advanced_rank() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.results_released_at is null and new.results_released_at is not null then
 insert into private.advanced_rank_snapshots(exam_id,student_id,score,maximum,released_at)
 select new.id,t.student_id,t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=new.id),new.results_released_at
 from private.advanced_exam_attempts t join private.advanced_rank_eligibility a on a.student_id=t.student_id and a.approved
 join public.profiles p on p.id=t.student_id and p.role='student' and p.status='active'
 where t.exam_id=new.id and t.submitted_at is not null and t.score is not null;
 end if;
 return new;
end $$;
create trigger advanced_rank_snapshot after update of results_released_at on private.advanced_exams for each row execute function private.snapshot_advanced_rank();
-- Reference exam defines authorized cohort; only own aggregate rank is disclosed.
-- Periods use IST; aggregate weighted percentage and shared competition rank.
-- Improvement compares first and last released normalized scores, at least two exams.
create function public.my_advanced_scope_rank(p_exam uuid,p_scope text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e private.advanced_exams%rowtype; result jsonb;
begin
 if private.has_admitted_session() is distinct from true or p_scope is null or p_scope not in ('exam','series','batch','academy','week','month','improvement') or not private.can_access_advanced_free_exam(p_exam) then return null;end if;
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
create or replace function public.my_advanced_exam_rank(p_exam uuid) returns jsonb language sql stable security definer set search_path='' as $$ select public.my_advanced_scope_rank(p_exam,'exam') $$;
revoke all on function private.snapshot_advanced_rank(),public.my_advanced_scope_rank(uuid,text),public.my_advanced_exam_rank(uuid) from public,anon,authenticated,service_role;
-- Approval workflow must verify all staff roles and test accounts; no eligibility grants yet.
-- No retrospective snapshots or public leaderboard. Subject scope requires reviewed taxonomy.
commit;

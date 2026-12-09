create table private.advanced_rank_eligibility_audit(
 id bigint generated always as identity primary key,
 student_id uuid not null references public.profiles(id),
 actor_id uuid not null references public.profiles(id),
 was_eligible boolean not null,
 is_eligible boolean not null,
 changed_at timestamptz not null default clock_timestamp()
);
alter table private.advanced_rank_eligibility_audit enable row level security;
revoke all on private.advanced_rank_eligibility_audit from public,anon,authenticated;

create function private.require_ranking_reviewer() returns uuid
language plpgsql set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_student_account_operator();
 if not exists(select 1 from public.profiles p where p.id=actor and private.workspace_role(p.role)='super_admin')
 then raise exception 'Not authorized' using errcode='42501';end if;
 return actor;
end $$;
revoke all on function private.require_ranking_reviewer() from public,anon,authenticated;

create function public.student_ranking_eligibility(p_student uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_ranking_reviewer();
 return (
  select coalesce(review.approved,false) from public.profiles p
  join auth.users u on u.id=p.id and u.email_confirmed_at is not null
  left join private.advanced_rank_eligibility review on review.student_id=p.id
  where p.id=p_student and p.id<>actor and p.role='student' and p.status in ('active','suspended')
  and not exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role<>'student')
 );
end $$;

create function public.review_student_ranking_eligibility(p_student uuid,p_expected boolean,p_approved boolean)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; account_status public.account_status; previous boolean;
begin
 actor:=private.require_ranking_reviewer();
 if p_expected is null or p_approved is null then return 'unavailable';end if;
 select p.status into account_status from public.profiles p
 join auth.users u on u.id=p.id and u.email_confirmed_at is not null
 where p.id=p_student and p.id<>actor and p.role='student' and p.status in ('active','suspended')
 for update of p;
 if not found or (p_approved and account_status<>'active')
 or exists(select 1 from public.account_role_memberships m where m.user_id=p_student and m.role<>'student')
 then return 'unavailable';end if;
 previous:=coalesce((select approved from private.advanced_rank_eligibility where student_id=p_student),false);
 if previous is distinct from p_expected then return 'conflict';end if;
 if previous=p_approved then return 'updated';end if;
 insert into private.advanced_rank_eligibility(student_id,approved,reviewed_by)
 values(p_student,p_approved,actor)
 on conflict(student_id) do update set approved=excluded.approved,reviewed_by=excluded.reviewed_by,reviewed_at=clock_timestamp();
 insert into private.advanced_rank_eligibility_audit(student_id,actor_id,was_eligible,is_eligible)
 values(p_student,actor,previous,p_approved);
 return 'updated';
end $$;
revoke all on function public.student_ranking_eligibility(uuid),public.review_student_ranking_eligibility(uuid,boolean,boolean)
 from public,anon,authenticated;
grant execute on function public.student_ranking_eligibility(uuid),public.review_student_ranking_eligibility(uuid,boolean,boolean)
 to authenticated;

-- Preserve prior released snapshots and exclude newly privileged accounts from future snapshots.
create or replace function private.snapshot_advanced_rank() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.results_released_at is null and new.results_released_at is not null then
  insert into private.advanced_rank_snapshots(exam_id,student_id,score,maximum,released_at)
  select new.id,t.student_id,t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=new.id),new.results_released_at
  from private.advanced_exam_attempts t join private.advanced_rank_eligibility a on a.student_id=t.student_id and a.approved
  join public.profiles p on p.id=t.student_id and p.role='student' and p.status='active'
  where t.exam_id=new.id and t.submitted_at is not null and t.score is not null
  and not exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role<>'student');
 end if;
 return new;
end $$;

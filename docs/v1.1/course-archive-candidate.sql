-- Candidate only. Apply after commerce and certificate foundations and isolated testing.
-- Conservative archive: only unused drafts; published courses remain unchanged.
begin;
create table private.course_lifecycle_events(
 id bigint generated always as identity primary key,
 course_id uuid not null references public.courses(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('archive_draft','restore_draft')),
 created_at timestamptz not null default now()
);
alter table private.course_lifecycle_events enable row level security;
revoke all on private.course_lifecycle_events from public,anon,authenticated;
create function public.transition_unused_course(p_course uuid,p_target text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid; current_status public.course_status;
begin
 actor:=private.require_academic_educator();
 select c.status into current_status from public.courses c join public.course_educators ce on ce.course_id=c.id
 where c.id=p_course and ce.educator_id=actor for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if p_target is null or not ((current_status='draft' and p_target='archived') or (current_status='archived' and p_target='draft')) then return false;end if;
 -- Do not touch any course with batches, purchase records, passes or certificates.
 if exists(select 1 from public.batches where course_id=p_course)
 or exists(select 1 from public.purchase_orders where course_id=p_course)
 or exists(select 1 from public.learning_entitlements where course_id=p_course)
 or exists(select 1 from public.learning_certificates where course_id=p_course) then return false;end if;
 update public.courses set status=p_target::public.course_status where id=p_course;
 insert into private.course_lifecycle_events(course_id,actor_id,action) values(p_course,actor,case when p_target='archived' then 'archive_draft' else 'restore_draft' end);
 return true;
end $$;
revoke all on function public.transition_unused_course(uuid,text) from public,anon,authenticated;
-- No execute grant until concurrency, authorization and lifecycle tests pass.
commit;

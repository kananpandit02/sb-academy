-- Candidate only. Apply after assignment-grade-release.sql and before its grants.
-- In-app inbox events are committed in the same transaction as published grades.
begin;
create table public.assignment_result_notifications(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null,
 student_id uuid not null,
 published_at timestamptz not null,
 read_at timestamptz,
 unique(assignment_id,student_id),
 foreign key(assignment_id,student_id) references public.assignment_submissions(assignment_id,student_id)
);
create index assignment_result_inbox_idx on public.assignment_result_notifications(student_id,published_at desc,id);
create index assignment_result_unread_idx on public.assignment_result_notifications(student_id) where read_at is null;
alter table public.assignment_result_notifications enable row level security;
revoke all on public.assignment_result_notifications from public,anon,authenticated;
grant select on public.assignment_result_notifications to authenticated;
create policy assignment_result_inbox_own on public.assignment_result_notifications for select to authenticated using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status='active')
 and exists(select 1 from public.assignment_submissions s where s.assignment_id=assignment_result_notifications.assignment_id and s.student_id=assignment_result_notifications.student_id and s.graded_at is not null)
);
create function private.record_assignment_result_notification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.graded_at is null and new.graded_at is not null and new.marks is not null then
 insert into public.assignment_result_notifications(assignment_id,student_id,published_at)
 values(new.assignment_id,new.student_id,new.graded_at)
 on conflict(assignment_id,student_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function private.record_assignment_result_notification() from public,anon,authenticated;
create trigger assignment_result_published after update of graded_at on public.assignment_submissions
 for each row execute function private.record_assignment_result_notification();
create function public.read_assignment_result_notification(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
 if actor is null then return false;end if;
 update public.assignment_result_notifications n set read_at=coalesce(n.read_at,clock_timestamp())
 where n.id=p_id and n.student_id=actor and exists(
 select 1 from public.assignment_submissions s join public.assignments a on a.id=s.assignment_id join public.enrollments e on e.batch_id=a.batch_id
 where s.assignment_id=n.assignment_id and s.student_id=actor and s.graded_at is not null and e.student_id=actor and e.status='approved');
 return found;
end $$;
revoke all on function public.read_assignment_result_notification(uuid) from public,anon,authenticated;
-- No historical backfill: notifications begin at activation.
-- No email, push or external delivery from this trigger.
-- Legacy grade RPC must be revoked at grading cutover.
-- Verify role isolation, publication rollback and repeated read before granting RPC.
commit;

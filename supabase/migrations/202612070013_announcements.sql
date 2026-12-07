begin;
create table public.batch_announcements(
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.batches(id) on delete restrict,
 title text not null check(char_length(title) between 1 and 200),
 body text not null check(char_length(body) between 1 and 5000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create index batch_announcements_recent_idx on public.batch_announcements(batch_id,created_at desc);
alter table public.batch_announcements enable row level security;
revoke all on public.batch_announcements from public,anon,authenticated;
grant select on public.batch_announcements to authenticated;
create policy announcement_read on public.batch_announcements for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (p.role='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=batch_announcements.batch_id and ce.educator_id=p.id))
 or (p.role='student' and exists(select 1 from public.enrollments e where e.batch_id=batch_announcements.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create','material_upload','announcement_publish'));
create function public.publish_batch_announcement(p_batch uuid,p_title text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200
 or p_body is null or char_length(trim(p_body)) not between 1 and 5000 then raise exception 'Invalid announcement' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if (select count(*) from public.batch_announcements where batch_id=p_batch and created_at>=now()-interval '1 day')>=30 then raise exception 'Daily announcement limit reached' using errcode='22023'; end if;
 insert into public.batch_announcements(batch_id,title,body,created_by) values(p_batch,trim(p_title),trim(p_body),actor) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'announcement_publish',resource);
 return resource;
end; $$;
revoke all on function public.publish_batch_announcement(uuid,text,text) from public,anon,authenticated;
grant execute on function public.publish_batch_announcement(uuid,text,text) to authenticated;
commit;

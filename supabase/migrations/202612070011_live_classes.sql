begin;
create table public.live_classes (
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.batches(id) on delete restrict,
 title text not null check(char_length(title) between 1 and 200),
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at and ends_at<=starts_at+interval '8 hours'),
 meet_url text not null check(meet_url ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'),
 created_at timestamptz not null default now()
);
create index live_classes_batch_start_idx on public.live_classes(batch_id,starts_at);
alter table public.live_classes enable row level security;
revoke all on public.live_classes from public,anon,authenticated;
grant select on public.live_classes to authenticated;
create policy live_class_read on public.live_classes for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (p.role='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=live_classes.batch_id and ce.educator_id=p.id))
 or (p.role='student' and exists(select 1 from public.enrollments e where e.batch_id=live_classes.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create'));
create function public.schedule_live_class(p_batch uuid,p_title text,p_start timestamptz,p_end timestamptz,p_meet text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_start is null or p_end is null
 or not isfinite(p_start) or not isfinite(p_end) or p_start<=now() or p_end<=p_start or p_end>p_start+interval '8 hours'
 or p_meet is null or p_meet !~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 then raise exception 'Invalid class' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if exists(select 1 from public.live_classes where batch_id=p_batch and starts_at<p_end and ends_at>p_start) then raise exception 'Class overlaps' using errcode='22023'; end if;
 insert into public.live_classes(batch_id,title,starts_at,ends_at,meet_url) values(p_batch,trim(p_title),p_start,p_end,p_meet) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'live_class_create',resource);
 return resource;
end; $$;
revoke all on function public.schedule_live_class(uuid,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.schedule_live_class(uuid,text,timestamptz,timestamptz,text) to authenticated;
commit;

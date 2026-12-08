-- Unapplied candidate. Existing assignments remain published.

alter table public.assignments add column lifecycle text not null default 'published' check(lifecycle in ('draft','published','archived'));
alter table public.assignments add column revision integer not null default 0 check(revision>=0);
create table private.assignment_lifecycle_events(
 id bigint generated always as identity primary key,
 assignment_id uuid not null references public.assignments(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('edit','extend','archive','publish','unpublish')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.assignment_lifecycle_events enable row level security;
revoke all on private.assignment_lifecycle_events from public,anon,authenticated;
-- Students retain access to archived assignments only if they submitted.
-- Avoid recursive submission/assignment RLS through a narrowly scoped helper.
create function private.has_own_assignment_submission(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assignment_submissions s where s.assignment_id=p_id and s.student_id=(select auth.uid()))
$$;
revoke all on function private.has_own_assignment_submission(uuid) from public,anon,authenticated;
grant execute on function private.has_own_assignment_submission(uuid) to authenticated;
create policy assignment_lifecycle_visibility on public.assignments as restrictive for select to authenticated using (
 lifecycle='published' or
 (lifecycle='archived' and private.has_own_assignment_submission(id)) or
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role='educator' and (select auth.jwt()->>'aal')='aal2')
);
create function public.manage_assignment(p_id uuid,p_revision integer,p_action text,p_title text default null,p_instructions text default null,p_due timestamptz default null,p_max integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.assignments%rowtype; submitted boolean;
begin
 actor:=private.require_academic_educator();
 select a.* into v from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where a.id=p_id and ce.educator_id=actor for update of a for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 select exists(select 1 from public.assignment_submissions s where s.assignment_id=p_id) into submitted;
 if p_action='edit' then
 if v.lifecycle='archived' or submitted or (v.lifecycle='published' and v.due_at<=clock_timestamp()) then return 'unavailable';end if;
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_instructions is null or char_length(trim(p_instructions)) not between 1 and 10000 or p_due is null or p_due<=clock_timestamp() or p_max is null or p_max not between 1 and 1000 then return 'invalid';end if;
 update public.assignments set title=trim(p_title),instructions=trim(p_instructions),due_at=p_due,max_marks=p_max,revision=revision+1 where id=p_id;
 elsif p_action='extend' then
 if v.lifecycle<>'published' or p_due is null or p_due<=greatest(v.due_at,clock_timestamp()) then return 'invalid';end if;
 update public.assignments set due_at=p_due,revision=revision+1 where id=p_id;
 elsif p_action='archive' then
 if v.lifecycle='archived' then return 'unavailable';end if;
 update public.assignments set lifecycle='archived',revision=revision+1 where id=p_id;
 elsif p_action='unpublish' then
 if v.lifecycle<>'published' or submitted then return 'unavailable';end if;
 update public.assignments set lifecycle='draft',revision=revision+1 where id=p_id;
 elsif p_action='publish' then
 if v.lifecycle<>'draft' or v.due_at<=clock_timestamp() or submitted then return 'unavailable';end if;
 if not exists(select 1 from public.batches b join public.courses c on c.id=b.course_id where b.id=v.batch_id and c.status='published') then return 'unavailable';end if;
 update public.assignments set lifecycle='published',revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.assignment_lifecycle_events(assignment_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.manage_assignment(uuid,integer,text,text,text,timestamptz,integer) from public,anon,authenticated;
-- Existing submission RPC must enforce lifecycle under the assignment row lock
-- before granting manage_assignment. Draft creation and grade release follow.

-- Candidate only: apply after assignment-lifecycle.sql in isolated environment.

create function public.create_assignment_draft(p_batch uuid,p_title text,p_instructions text,p_due timestamptz,p_max integer) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_instructions is null or char_length(trim(p_instructions)) not between 1 and 10000 or p_due is null or p_due<=clock_timestamp() or p_max is null or p_max not between 1 and 1000 then raise exception 'Invalid assignment' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of b,c,ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 insert into public.assignments(batch_id,title,instructions,due_at,max_marks,created_by,lifecycle) values(p_batch,trim(p_title),trim(p_instructions),p_due,p_max,actor,'draft') returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_create',resource);
 return resource;
end; $$;
create or replace function public.submit_assignment(p_assignment uuid,p_answer text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_answer is null or char_length(trim(p_answer)) not between 1 and 20000 then raise exception 'Invalid answer' using errcode='22023'; end if;
 select a.due_at into deadline from public.assignments a join public.enrollments e on e.batch_id=a.batch_id where a.id=p_assignment and a.lifecycle='published' and e.student_id=actor and e.status='approved' for share of a,e;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if clock_timestamp()>=deadline then raise exception 'Deadline passed' using errcode='22023'; end if;
 insert into public.assignment_submissions(assignment_id,student_id,answer) values(p_assignment,actor,trim(p_answer)) on conflict do nothing;
 if not found then return false; end if;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_submit',p_assignment);
 return true;
end; $$;
-- Draft creation is not callable until release grants and tests are approved.
revoke all on function public.create_assignment_draft(uuid,text,text,timestamptz,integer) from public,anon,authenticated;
-- Existing submit grant is preserved; assignment SHARE lock serializes against
-- lifecycle UPDATE lock, including archive, unpublish and deadline changes.

-- Unapplied candidate. Depends on assignment-lifecycle and draft-submission.
-- One immutable document or handwritten image per final submission.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('assignment-answers','assignment-answers',false,5242880,array['application/pdf','image/jpeg','image/png']);
create table public.assignment_attachments(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.assignments(id),
 student_id uuid not null references public.profiles(id),
 file_format text not null check(file_format in ('pdf','jpg','png')),
 object_path text not null unique,
 created_at timestamptz not null default now(),
 finalized_at timestamptz,
 unique(assignment_id,student_id),
 check(object_path=assignment_id::text||'/'||student_id::text||'/'||id::text||'.'||file_format)
);
alter table public.assignment_attachments enable row level security;
revoke all on public.assignment_attachments from public,anon,authenticated;
grant select on public.assignment_attachments to authenticated;
create policy assignment_attachment_read on public.assignment_attachments for select to authenticated using(
 exists(select 1 from public.assignments a where a.id=assignment_id)
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and
 ((p.role='student' and p.id=student_id) or (p.role='educator' and (select auth.jwt()->>'aal')='aal2' and finalized_at is not null)))
);
create policy assignment_attachment_upload on storage.objects for insert to authenticated with check(
 bucket_id='assignment-answers' and exists(
 select 1 from public.assignment_attachments t join public.assignments a on a.id=t.assignment_id
 where t.object_path=name and t.student_id=(select auth.uid()) and t.finalized_at is null
 and a.lifecycle='published' and a.due_at>clock_timestamp())
);
create policy assignment_attachment_download on storage.objects for select to authenticated using(
 bucket_id='assignment-answers' and exists(select 1 from public.assignment_attachments t where t.object_path=name and t.finalized_at is not null)
);
create policy assignment_attachment_immutable_update on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'assignment-answers') with check(bucket_id<>'assignment-answers');
create policy assignment_attachment_immutable_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'assignment-answers');
create function public.reserve_assignment_attachment(p_assignment uuid,p_format text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assignments%rowtype; v public.assignment_attachments%rowtype; resource uuid:=gen_random_uuid(); path text;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
 if actor is null or p_format is null or p_format not in ('pdf','jpg','png') then return null;end if;
 select x.* into a from public.assignments x join public.enrollments e on e.batch_id=x.batch_id
 where x.id=p_assignment and x.lifecycle='published' and e.student_id=actor and e.status='approved' for share of x,e;
 if not found or a.due_at<=clock_timestamp() then return null;end if;
 if exists(select 1 from public.assignment_submissions s where s.assignment_id=p_assignment and s.student_id=actor) then return null;end if;
 path:=p_assignment::text||'/'||actor::text||'/'||resource::text||'.'||p_format;
 insert into public.assignment_attachments(id,assignment_id,student_id,file_format,object_path) values(resource,p_assignment,actor,p_format,path) on conflict(assignment_id,student_id) do nothing;
 select t.* into v from public.assignment_attachments t where t.assignment_id=p_assignment and t.student_id=actor;
 if v.file_format<>p_format or v.finalized_at is not null then return null;end if;
 return v.object_path;
end $$;
create function public.submit_assignment_document(p_assignment uuid,p_path text,p_answer text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz; v public.assignment_attachments%rowtype; expected_mime text;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
 if actor is null or p_answer is null or char_length(p_answer)>20000 then return false;end if;
 select a.due_at into deadline from public.assignments a join public.enrollments e on e.batch_id=a.batch_id
 where a.id=p_assignment and a.lifecycle='published' and e.student_id=actor and e.status='approved' for share of a,e;
 if not found or deadline<=clock_timestamp() then return false;end if;
 select t.* into v from public.assignment_attachments t where t.assignment_id=p_assignment and t.student_id=actor and t.object_path=p_path for update;
 if not found then return false;end if;
 if v.finalized_at is not null then return true;end if;
 expected_mime:=case v.file_format when 'pdf' then 'application/pdf' when 'jpg' then 'image/jpeg' when 'png' then 'image/png' end;
 if not exists(select 1 from storage.objects o where o.bucket_id='assignment-answers' and o.name=v.object_path and o.metadata->>'mimetype'=expected_mime and case when o.metadata->>'size' ~ '^[0-9]{1,10}$' then (o.metadata->>'size')::bigint between 12 and 5242880 else false end) then return false;end if;
 insert into public.assignment_submissions(assignment_id,student_id,answer) values(p_assignment,actor,coalesce(nullif(trim(p_answer),''),'[Document submission]')) on conflict do nothing;
 if not found then return false;end if;
 update public.assignment_attachments set finalized_at=clock_timestamp() where id=v.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_submit',p_assignment);
 return true;
end $$;
revoke all on function public.reserve_assignment_attachment(uuid,text),public.submit_assignment_document(uuid,text,text) from public,anon,authenticated;
-- No new RPC grants. Trusted content scanning, abandoned reservation recovery,
-- cross-student tests and isolated database verification required before enablement.

-- Candidate only; apply after assignment lifecycle and document candidates.
-- Keep unpublished marks outside the student-readable submissions table.

create table private.assignment_grade_drafts(
 assignment_id uuid not null,
 student_id uuid not null,
 marks integer not null check(marks between 0 and 1000),
 feedback text not null check(char_length(feedback)<=5000),
 revision integer not null default 1 check(revision>0),
 graded_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 primary key(assignment_id,student_id),
 foreign key(assignment_id,student_id) references public.assignment_submissions(assignment_id,student_id)
);
create table private.assignment_grade_events(
 id bigint generated always as identity primary key,
 assignment_id uuid not null references public.assignments(id),
 student_id uuid not null references public.profiles(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('draft_save','publish')),
 previous_values jsonb,
 created_at timestamptz not null default now()
);
alter table private.assignment_grade_drafts enable row level security;
alter table private.assignment_grade_events enable row level security;
revoke all on private.assignment_grade_drafts,private.assignment_grade_events from public,anon,authenticated;
create function public.save_assignment_grade_draft(p_assignment uuid,p_student uuid,p_marks integer,p_feedback text,p_revision integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; maximum integer; old private.assignment_grade_drafts%rowtype; s public.assignment_submissions%rowtype;
begin
 actor:=private.require_academic_educator();
 select a.max_marks into maximum from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where a.id=p_assignment and ce.educator_id=actor and a.lifecycle in ('published','archived') for share of a,b,ce;
 if not found then return 'unavailable';end if;
 if p_marks is null or p_marks not between 0 and maximum or p_feedback is null or char_length(p_feedback)>5000 or p_revision is null or p_revision<0 or p_revision>=2147483647 then return 'invalid';end if;
 select * into s from public.assignment_submissions where assignment_id=p_assignment and student_id=p_student for update;
 if not found or s.graded_at is not null then return 'unavailable';end if;
 select * into old from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=p_student for update;
 if coalesce(old.revision,0)<>p_revision then return 'conflict';end if;
 insert into private.assignment_grade_drafts(assignment_id,student_id,marks,feedback,graded_by)
 values(p_assignment,p_student,p_marks,trim(p_feedback),actor)
 on conflict(assignment_id,student_id) do update set marks=excluded.marks,feedback=excluded.feedback,graded_by=actor,revision=assignment_grade_drafts.revision+1,updated_at=clock_timestamp();
 insert into private.assignment_grade_events(assignment_id,student_id,actor_id,action,previous_values) values(p_assignment,p_student,actor,'draft_save',case when old.revision is null then null else to_jsonb(old) end);
 return 'updated';
end $$;
create function public.assignment_grade_drafts(p_assignment uuid,p_after uuid default null)
returns table(student_id uuid,marks integer,feedback text,revision integer)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 if not exists(select 1 from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id where a.id=p_assignment and ce.educator_id=actor) then raise exception 'Not authorized' using errcode='42501';end if;
 return query select d.student_id,d.marks,d.feedback,d.revision from private.assignment_grade_drafts d where d.assignment_id=p_assignment and (p_after is null or d.student_id>p_after) order by d.student_id limit 51;
end $$;
-- Publish only the explicitly reviewed revisions, atomically, at most 100 per batch.
create function public.publish_assignment_grades(p_assignment uuid,p_students uuid[],p_revisions integer[])
returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assignments%rowtype; n integer; i integer; d private.assignment_grade_drafts%rowtype; s public.assignment_submissions%rowtype;
begin
 actor:=private.require_academic_educator();
 n:=cardinality(p_students);
 if n is null or n not between 1 and 100 or cardinality(p_revisions) is distinct from n or array_ndims(p_students)<>1 or array_ndims(p_revisions)<>1 or array_lower(p_students,1)<>1 or array_lower(p_revisions,1)<>1 or array_position(p_students,null) is not null or array_position(p_revisions,null) is not null or (select count(distinct x) from unnest(p_students) x)<>n then raise exception 'Invalid selection' using errcode='22023';end if;
 select x.* into a from public.assignments x join public.batches b on b.id=x.batch_id join public.course_educators ce on ce.course_id=b.course_id where x.id=p_assignment and ce.educator_id=actor for update of x for share of b,ce;
 if not found or a.lifecycle not in ('published','archived') or (a.lifecycle='published' and a.due_at>clock_timestamp()) then raise exception 'Publication unavailable' using errcode='22023';end if;
 for i in 1..n loop
 select * into s from public.assignment_submissions where assignment_id=p_assignment and student_id=p_students[i] for update;
 if not found or s.graded_at is not null then raise exception 'Submission conflict' using errcode='40001';end if;
 select * into d from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=p_students[i] for update;
 if not found or d.revision<>p_revisions[i] or d.marks>a.max_marks then raise exception 'Grade conflict' using errcode='40001';end if;
 update public.assignment_submissions set marks=d.marks,feedback=d.feedback,graded_at=clock_timestamp() where assignment_id=p_assignment and student_id=d.student_id;
 insert into private.assignment_grade_events(assignment_id,student_id,actor_id,action,previous_values) values(p_assignment,d.student_id,actor,'publish',to_jsonb(d));
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_grade',p_assignment);
 delete from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=d.student_id;
 end loop;
 return n;
end $$;
revoke all on function public.save_assignment_grade_draft(uuid,uuid,integer,text,integer),public.assignment_grade_drafts(uuid,uuid),public.publish_assignment_grades(uuid,uuid[],integer[]) from public,anon,authenticated;
-- At activation revoke legacy grade_assignment execute to prevent bypass.
-- Existing published grades remain unchanged; controlled corrections require a separate audited workflow.
-- No new execute grants until isolated tests and dashboard cutover.

-- Candidate only. Apply after assignment-grade-release.sql and before its grants.
-- In-app inbox events are committed in the same transaction as published grades.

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

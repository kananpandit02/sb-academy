-- Unapplied candidate. Depends on assignment-lifecycle and draft-submission.
-- One immutable document or handwritten image per final submission.
begin;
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
commit;

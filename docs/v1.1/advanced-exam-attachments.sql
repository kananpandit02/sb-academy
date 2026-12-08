-- Unapplied candidate; after advanced-exam-session-recovery.
-- Private immutable objects. No direct student storage policies or RPC grants in this phase.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('advanced-exam-answers','advanced-exam-answers',false,2097152,array['application/pdf','image/jpeg','image/png']);
create table private.advanced_exam_attachments(
 id uuid primary key default gen_random_uuid(),
 attempt_id uuid not null,
 exam_id uuid not null,
 question_id uuid not null,
 student_id uuid not null references public.profiles(id),
 format text not null check(format in ('pdf','jpg','png')),
 object_path text not null unique,
 byte_size integer not null check(byte_size between 12 and 2097152),
 reserved_at timestamptz not null default clock_timestamp(),
 ready_at timestamptz,
 discarded_at timestamptz,
 foreign key(attempt_id,exam_id) references private.advanced_exam_attempts(id,exam_id),
 foreign key(question_id,exam_id) references private.advanced_exam_questions(id,exam_id),
 check(object_path=attempt_id::text||'/'||question_id::text||'/'||id::text||'.'||format),
 check(ready_at is null or ready_at>=reserved_at)
);
create unique index advanced_exam_attachment_active_idx on private.advanced_exam_attachments(attempt_id,question_id) where discarded_at is null;
create index advanced_exam_attachment_attempt_idx on private.advanced_exam_attachments(attempt_id);
alter table private.advanced_exam_attachments enable row level security;
revoke all on private.advanced_exam_attachments from public,anon,authenticated;
-- Prevent broader authenticated storage policies from accidentally exposing this bucket.
create policy advanced_exam_answer_no_direct_read on storage.objects as restrictive for select to authenticated,anon using(bucket_id<>'advanced-exam-answers');
create policy advanced_exam_answer_no_direct_insert on storage.objects as restrictive for insert to authenticated,anon with check(bucket_id<>'advanced-exam-answers');
create policy advanced_exam_answer_no_direct_update on storage.objects as restrictive for update to authenticated,anon using(bucket_id<>'advanced-exam-answers') with check(bucket_id<>'advanced-exam-answers');
create policy advanced_exam_answer_no_direct_delete on storage.objects as restrictive for delete to authenticated,anon using(bucket_id<>'advanced-exam-answers');
-- Trusted service operation; identity and browser digest are derived server-side.
create function private.lock_exam_attachment_attempt(p_user uuid,p_session uuid,p_digest text,p_attempt uuid) returns private.advanced_exam_attempts
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype;
begin
 if p_user is null or p_session is null or p_digest is null then raise exception 'Not authorized' using errcode='42501';end if;
 if public.sb_validate_device(p_user,p_session,p_digest) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>clock_timestamp())) then raise exception 'Not authorized' using errcode='42501';end if;
 perform 1 from public.profiles p where p.id=p_user and p.role='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=p_user and a.auth_session_id=p_session for update;
 if not found or t.submitted_at is not null or t.deadline<=clock_timestamp() then raise exception 'Attempt unavailable' using errcode='42501';end if;
 if not exists(select 1 from private.advanced_exams e where e.id=t.exam_id and e.lifecycle='published' and e.access_model='free'
 and (e.series_id is null or exists(select 1 from public.test_series s where s.id=e.series_id and s.batch_id=e.batch_id and s.lifecycle='published' and s.access_model='free'))
 and (exists(select 1 from public.enrollments n where n.batch_id=e.batch_id and n.student_id=p_user and n.status='approved') or exists(select 1 from public.test_series_enrollments n where n.series_id=e.series_id and n.student_id=p_user))) then raise exception 'Not authorized' using errcode='42501';end if;
 return t;
end $$;
create function public.sb_reserve_exam_attachment(p_user uuid,p_session uuid,p_digest text,p_attempt uuid,p_question uuid,p_format text,p_bytes integer) returns text
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; a private.advanced_exam_attachments%rowtype; v uuid:=gen_random_uuid(); path text;
begin
 if p_format is null or p_format not in ('pdf','jpg','png') or p_bytes is null or p_bytes not between 12 and 2097152 then return null;end if;
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 if not exists(select 1 from private.advanced_exam_questions q where q.id=p_question and q.exam_id=t.exam_id and q.kind='written') then return null;end if;
 select * into a from private.advanced_exam_attachments x where x.attempt_id=t.id and x.question_id=p_question and x.discarded_at is null;
 if found then return case when a.ready_at is null and a.format=p_format and a.byte_size=p_bytes then a.object_path else null end;end if;
 -- Count discarded reservations as well to bound abuse and orphaned uploads.
 if (select count(*) from private.advanced_exam_attachments x where x.attempt_id=t.id)>=10 or
 (select coalesce(sum(x.byte_size),0) from private.advanced_exam_attachments x where x.student_id=p_user)+p_bytes>20971520 then return null;end if;
 if t.deadline<=clock_timestamp() then return null;end if;
 path:=t.id::text||'/'||p_question::text||'/'||v::text||'.'||p_format;
 insert into private.advanced_exam_attachments(id,attempt_id,exam_id,question_id,student_id,format,object_path,byte_size)
 values(v,t.id,t.exam_id,p_question,p_user,p_format,path,p_bytes);
 return path;
end $$;
create function public.sb_finish_exam_attachment(p_user uuid,p_session uuid,p_digest text,p_attempt uuid,p_path text) returns boolean
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; a private.advanced_exam_attachments%rowtype; mime text;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 select * into a from private.advanced_exam_attachments x where x.attempt_id=t.id and x.student_id=p_user and x.object_path=p_path and x.discarded_at is null for update;
 if not found then return false;end if;
 if a.ready_at is not null then return true;end if;
 mime:=case a.format when 'pdf' then 'application/pdf' when 'jpg' then 'image/jpeg' else 'image/png' end;
 if not exists(select 1 from storage.objects o where o.bucket_id='advanced-exam-answers' and o.name=a.object_path and o.metadata->>'mimetype'=mime and o.metadata->>'size'=a.byte_size::text) then return false;end if;
 if t.deadline<=clock_timestamp() or t.revision>=2147483647 then return false;end if;
 update private.advanced_exam_attachments set ready_at=clock_timestamp() where id=a.id;
 update private.advanced_exam_attempts set revision=revision+1 where id=t.id;
 return true;
end $$;
revoke all on function private.lock_exam_attachment_attempt(uuid,uuid,text,uuid),public.sb_reserve_exam_attachment(uuid,uuid,text,uuid,uuid,text,integer),public.sb_finish_exam_attachment(uuid,uuid,text,uuid,text) from public,anon,authenticated,service_role;
-- No execute grants or deployment. Trusted upload must validate actual bytes and scan content
-- before marking ready. Never trust browser MIME metadata alone. Upload via server-only backend,
-- no upsert or client signed upload token. No SQL deletion of storage objects.
-- Next: revision-aware attach/remove API, abandoned file cleanup, educator read authorization,
-- and finalizer changes so a ready attachment alone requires manual grading rather than zero.
-- Provisional quotas: 2 MiB per file, 10 lifetime reservations per attempt, 20 MiB per student.
-- Validate device registry signature, lock ordering, concurrent submission and storage policies
-- in isolated staging before enabling any endpoint.
commit;

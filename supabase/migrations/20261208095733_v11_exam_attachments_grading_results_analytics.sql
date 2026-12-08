-- Unapplied candidate; after advanced-exam-session-recovery.
-- Private immutable objects. No direct student storage policies or RPC grants in this phase.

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

-- Unapplied candidate after advanced-exam-attachments.sql.
-- Replacement stages a new immutable object; the prior ready attachment stays active
-- until the replacement is verified and atomically promoted. No API grants.

alter table private.advanced_exam_attachments add column replaces_id uuid references private.advanced_exam_attachments(id);
drop index private.advanced_exam_attachment_active_idx;
create unique index advanced_exam_attachment_ready_idx on private.advanced_exam_attachments(attempt_id,question_id) where discarded_at is null and ready_at is not null;
create unique index advanced_exam_attachment_pending_idx on private.advanced_exam_attachments(attempt_id,question_id) where discarded_at is null and ready_at is null;
-- Disable old mutation signatures to avoid bypassing optimistic revision checks.
drop function public.sb_reserve_exam_attachment(uuid,uuid,text,uuid,uuid,text,integer);
drop function public.sb_finish_exam_attachment(uuid,uuid,text,uuid,text);
create function public.sb_reserve_exam_attachment(p_user uuid,p_session uuid,p_digest text,p_attempt uuid,p_question uuid,p_format text,p_bytes integer,p_revision integer,p_replace uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; a private.advanced_exam_attachments%rowtype; prior uuid; v uuid:=gen_random_uuid(); path text;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if p_format is null or p_format not in ('pdf','jpg','png') or p_bytes is null or p_bytes not between 12 and 2097152 then return jsonb_build_object('status','invalid');end if;
 if not exists(select 1 from private.advanced_exam_questions q where q.id=p_question and q.exam_id=t.exam_id and q.kind='written') then return jsonb_build_object('status','invalid');end if;
 select x.id into prior from private.advanced_exam_attachments x where x.attempt_id=t.id and x.question_id=p_question and x.ready_at is not null and x.discarded_at is null;
 if prior is distinct from p_replace then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 select * into a from private.advanced_exam_attachments x where x.attempt_id=t.id and x.question_id=p_question and x.ready_at is null and x.discarded_at is null;
 if found then
 if a.format=p_format and a.byte_size=p_bytes and a.replaces_id is not distinct from prior then return jsonb_build_object('status','reserved','id',a.id,'path',a.object_path);end if;
 return jsonb_build_object('status','pending');
 end if;
 if (select count(*) from private.advanced_exam_attachments x where x.attempt_id=t.id)>=10 or
 (select coalesce(sum(x.byte_size),0) from private.advanced_exam_attachments x where x.student_id=p_user)+p_bytes>20971520 then return jsonb_build_object('status','quota');end if;
 if t.deadline<=clock_timestamp() then return jsonb_build_object('status','expired');end if;
 path:=t.id::text||'/'||p_question::text||'/'||v::text||'.'||p_format;
 insert into private.advanced_exam_attachments(id,attempt_id,exam_id,question_id,student_id,format,object_path,byte_size,replaces_id)
 values(v,t.id,t.exam_id,p_question,p_user,p_format,path,p_bytes,prior);
 return jsonb_build_object('status','reserved','id',v,'path',path);
end $$;
create function public.sb_finish_exam_attachment(p_user uuid,p_session uuid,p_digest text,p_attempt uuid,p_attachment uuid,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; a private.advanced_exam_attachments%rowtype; prior uuid; mime text;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 select * into a from private.advanced_exam_attachments x where x.id=p_attachment and x.attempt_id=t.id and x.student_id=p_user and x.discarded_at is null for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 if a.ready_at is not null then return jsonb_build_object('status','ready','revision',t.revision);end if;
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 select x.id into prior from private.advanced_exam_attachments x where x.attempt_id=t.id and x.question_id=a.question_id and x.ready_at is not null and x.discarded_at is null;
 if prior is distinct from a.replaces_id then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 mime:=case a.format when 'pdf' then 'application/pdf' when 'jpg' then 'image/jpeg' else 'image/png' end;
 if not exists(select 1 from storage.objects o where o.bucket_id='advanced-exam-answers' and o.name=a.object_path and o.metadata->>'mimetype'=mime and o.metadata->>'size'=a.byte_size::text) then return jsonb_build_object('status','invalid');end if;
 if t.deadline<=clock_timestamp() then return jsonb_build_object('status','expired');end if;
 if t.revision>=2147483647 then return jsonb_build_object('status','unavailable');end if;
 update private.advanced_exam_attachments set discarded_at=clock_timestamp() where id=prior;
 update private.advanced_exam_attachments set ready_at=clock_timestamp() where id=a.id;
 update private.advanced_exam_attempts set revision=revision+1 where id=t.id returning revision into t.revision;
 return jsonb_build_object('status','ready','revision',t.revision);
end $$;
create function public.sb_discard_exam_attachment(p_user uuid,p_session uuid,p_digest text,p_attempt uuid,p_attachment uuid,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; a private.advanced_exam_attachments%rowtype;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 select * into a from private.advanced_exam_attachments x where x.id=p_attachment and x.attempt_id=t.id and x.student_id=p_user for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 if a.discarded_at is not null then return jsonb_build_object('status','discarded','revision',t.revision);end if;
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if t.deadline<=clock_timestamp() then return jsonb_build_object('status','expired');end if;
 if t.revision>=2147483647 then return jsonb_build_object('status','unavailable');end if;
 update private.advanced_exam_attachments set discarded_at=clock_timestamp() where id=a.id or (replaces_id=a.id and ready_at is null and discarded_at is null);
 if a.ready_at is not null then update private.advanced_exam_attempts set revision=revision+1 where id=t.id returning revision into t.revision;end if;
 return jsonb_build_object('status','discarded','revision',t.revision);
end $$;
create or replace function private.finalize_advanced_attempt(p_attempt uuid)
returns void language plpgsql set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype; q record; a jsonb; m numeric; total numeric; pending integer:=0; n integer:=0;
begin
 select * into strict t from private.advanced_exam_attempts where id=p_attempt for update;
 if t.submitted_at is not null then return;end if;
 select * into strict e from private.advanced_exams where id=t.exam_id;
 total:=0;
 for q in select x.*,k.answer_key from private.advanced_exam_questions x join private.advanced_exam_keys k on k.question_id=x.id where x.exam_id=t.exam_id order by x.position loop
 n:=n+1;
 select answer into a from private.advanced_exam_answers where attempt_id=t.id and question_id=q.id;
 a:=coalesce(a,'null'::jsonb);
 if q.kind='written' and exists(select 1 from private.advanced_exam_attachments d where d.attempt_id=t.id and d.question_id=q.id and d.ready_at is not null and d.discarded_at is null) then
 m:=null; -- Attachment-only responses must receive manual evaluation.
 else
 m:=private.score_advanced_exam_answer(q.kind,q.options,q.answer_key,a,q.marks,q.negative_marks,q.partial_credit);
 end if;
 if m is null then pending:=pending+1;else total:=total+m;end if;
 insert into private.advanced_exam_answers(attempt_id,exam_id,question_id,answer,marks)
 values(t.id,t.exam_id,q.id,a,m) on conflict(attempt_id,question_id) do update set marks=excluded.marks;
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_exam_questions where exam_id=t.exam_id) then raise exception 'Incomplete exam snapshot';end if;
 update private.advanced_exam_attempts set submitted_at=clock_timestamp(),score=case when pending>0 then null when e.floor_at_zero then greatest(0,total) else total end where id=t.id;
end $$;

revoke all on function public.sb_reserve_exam_attachment(uuid,uuid,text,uuid,uuid,text,integer,integer,uuid),public.sb_finish_exam_attachment(uuid,uuid,text,uuid,uuid,integer),public.sb_discard_exam_attachment(uuid,uuid,text,uuid,uuid,integer),private.finalize_advanced_attempt(uuid) from public,anon,authenticated,service_role;
-- Staged files never count toward grading; discarded files are excluded.
-- Keep discarded metadata until a trusted Storage API cleanup worker confirms deletion.
-- Before enabling: content scanning, matching exact upload identity, retry semantics,
-- lock ordering, cumulative quota review, isolated SQL tests and explicit API grants.

-- Unapplied candidate; after advanced-exam-attachment-management.

create function public.sb_list_exam_attachments(p_user uuid,p_session uuid,p_digest text,p_attempt uuid)
returns table(id uuid,question_id uuid,format text,byte_size integer,ready boolean)
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 return query select a.id,a.question_id,a.format,a.byte_size,a.ready_at is not null from private.advanced_exam_attachments a where a.attempt_id=t.id and a.discarded_at is null;
end $$;
create function public.educator_exam_attachment_catalog(p_exam uuid,p_after uuid default null)
returns table(id uuid,attempt_id uuid,question_id uuid,student_id uuid,format text,byte_size integer)
language plpgsql security definer set search_path='' as $$
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 if not exists(select 1 from private.advanced_exams e where e.id=p_exam and private.assessment_teacher(e.batch_id)) then raise exception 'Not authorized' using errcode='42501';end if;
 return query select a.id,a.attempt_id,a.question_id,a.student_id,a.format,a.byte_size from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id where a.exam_id=p_exam and t.submitted_at is not null and a.ready_at is not null and a.discarded_at is null and (p_after is null or a.id>p_after) order by a.id limit 51;
end $$;
create function public.educator_exam_attachment_path(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select a.object_path from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id join private.advanced_exams e on e.id=a.exam_id where private.has_admitted_session() and a.id=p_id and t.submitted_at is not null and a.ready_at is not null and a.discarded_at is null and private.assessment_teacher(e.batch_id)
$$;
alter table private.advanced_exam_attachments add column purged_at timestamptz;
-- Cleanup candidates: discarded files or abandoned pending reservations of closed attempts.
-- Never delete ready submitted answers. Worker must use Storage API and verify absence.
create function public.sb_exam_attachment_cleanup_candidates() returns table(id uuid,object_path text)
language sql security definer set search_path='' as $$
 select a.id,a.object_path from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id where a.purged_at is null and a.reserved_at<clock_timestamp()-interval '24 hours' and (a.discarded_at is not null or (a.ready_at is null and (t.submitted_at is not null or t.deadline<=clock_timestamp()))) order by a.reserved_at limit 50
$$;
create function public.sb_exam_attachment_confirm_purge(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update private.advanced_exam_attachments a set purged_at=clock_timestamp(),discarded_at=coalesce(a.discarded_at,clock_timestamp()) from private.advanced_exam_attempts t where a.id=p_id and a.attempt_id=t.id and a.purged_at is null and a.reserved_at<clock_timestamp()-interval '24 hours' and (a.discarded_at is not null or (a.ready_at is null and (t.submitted_at is not null or t.deadline<=clock_timestamp()))) and not exists(select 1 from storage.objects o where o.bucket_id='advanced-exam-answers' and o.name=a.object_path);
 return found;
end $$;
create function public.sb_exam_attachment_usage() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('reserved_bytes',coalesce(sum(byte_size) filter(where purged_at is null),0),'ready_files',count(*) filter(where ready_at is not null and discarded_at is null),'discarded_files',count(*) filter(where discarded_at is not null and purged_at is null)) from private.advanced_exam_attachments
$$;
revoke all on function public.sb_list_exam_attachments(uuid,uuid,text,uuid),public.educator_exam_attachment_catalog(uuid,uuid),public.educator_exam_attachment_path(uuid),public.sb_exam_attachment_cleanup_candidates(),public.sb_exam_attachment_confirm_purge(uuid),public.sb_exam_attachment_usage() from public,anon,authenticated,service_role;
-- No grants until integration tests; cleanup must be isolated from late in-flight uploads.
-- Existing cumulative reservation cap deliberately unchanged until verified retention policy.

-- Unapplied candidate after advanced-exam-attachment-operations.
-- Private drafts; committing grades does not publish student results.

alter table private.advanced_exam_attempts add column grading_revision integer not null default 1 check(grading_revision>0);
alter table private.advanced_exam_attempts add column grading_completed_at timestamptz;
alter table private.advanced_exam_answers add column grading_feedback text check(char_length(grading_feedback)<=2000);
create table private.advanced_exam_grade_drafts(
 attempt_id uuid not null, question_id uuid not null,
 marks numeric(5,2) not null check(marks between 0 and 100),
 feedback text not null default '' check(char_length(feedback)<=2000),
 educator_id uuid not null references public.profiles(id),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(attempt_id,question_id),
 foreign key(attempt_id,question_id) references private.advanced_exam_answers(attempt_id,question_id)
);
create table private.advanced_exam_grade_audit(
 id bigint generated always as identity primary key,
 attempt_id uuid not null references private.advanced_exam_attempts(id),
 educator_id uuid not null references public.profiles(id),
 action text not null check(action in ('draft','commit')),
 revision integer not null,
 changes jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table private.advanced_exam_grade_drafts enable row level security;
alter table private.advanced_exam_grade_audit enable row level security;
revoke all on private.advanced_exam_grade_drafts,private.advanced_exam_grade_audit from public,anon,authenticated;
create index advanced_exam_grade_audit_attempt_idx on private.advanced_exam_grade_audit(attempt_id,id);
create function public.advanced_grading_queue(p_exam uuid,p_after uuid default null)
returns table(id uuid,student_id uuid,submitted_at timestamptz,revision integer,pending bigint,complete boolean)
language plpgsql security definer set search_path='' as $$
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 if not exists(select 1 from private.advanced_exams e where e.id=p_exam and private.assessment_teacher(e.batch_id)) then raise exception 'Not authorized' using errcode='42501';end if;
 return query select t.id,t.student_id,t.submitted_at,t.grading_revision,
 (select count(*) from private.advanced_exam_answers a where a.attempt_id=t.id and a.marks is null),t.score is not null
 from private.advanced_exam_attempts t where t.exam_id=p_exam and t.submitted_at is not null and (p_after is null or t.id>p_after) order by t.id limit 51;
end $$;
create function public.advanced_grading_detail(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and submitted_at is not null for share;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into strict e from private.advanced_exams where id=t.exam_id;
 if not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 return jsonb_build_object('id',t.id,'revision',t.grading_revision,'score',t.score,'questions',coalesce((
 select jsonb_agg(jsonb_build_object('id',q.id,'position',q.position,'prompt',q.prompt,'math',q.math,'maximum',q.marks,'answer',a.answer,'marks',a.marks,'feedback',a.grading_feedback,'draft_marks',d.marks,'draft_feedback',d.feedback,'attachment_id',(select z.id from private.advanced_exam_attachments z where z.attempt_id=t.id and z.question_id=q.id and z.ready_at is not null and z.discarded_at is null)) order by q.position)
 from private.advanced_exam_answers a join private.advanced_exam_questions q on q.id=a.question_id and q.exam_id=t.exam_id
 left join private.advanced_exam_grade_drafts d on d.attempt_id=t.id and d.question_id=q.id
 where a.attempt_id=t.id and q.kind='written'),'[]'::jsonb));
end $$;
create function public.save_advanced_grade_draft(p_attempt uuid,p_revision integer,p_question uuid,p_marks numeric,p_feedback text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype; q private.advanced_exam_questions%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and submitted_at is not null for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into strict e from private.advanced_exams where id=t.exam_id;
 if not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if t.grading_completed_at is not null then return jsonb_build_object('status','locked');end if;
 if t.grading_revision is distinct from p_revision then return jsonb_build_object('status','conflict');end if;
 select * into q from private.advanced_exam_questions where id=p_question and exam_id=t.exam_id and kind='written';
 if not found or p_marks is null or p_marks::text in ('NaN','Infinity','-Infinity') or p_marks<0 or p_marks>q.marks or p_marks<>round(p_marks,2) or p_feedback is null or char_length(p_feedback)>2000 or t.grading_revision>=2147483647 then return jsonb_build_object('status','invalid');end if;
 -- Only responses requiring manual grading (not automatically scored blanks).
 if not exists(select 1 from private.advanced_exam_answers a where a.attempt_id=t.id and a.question_id=q.id and a.marks is null) then return jsonb_build_object('status','invalid');end if;
 insert into private.advanced_exam_grade_drafts(attempt_id,question_id,marks,feedback,educator_id)
 values(t.id,q.id,p_marks,p_feedback,auth.uid()) on conflict(attempt_id,question_id) do update set marks=excluded.marks,feedback=excluded.feedback,educator_id=excluded.educator_id,updated_at=clock_timestamp();
 update private.advanced_exam_attempts set grading_revision=grading_revision+1 where id=t.id returning grading_revision into t.grading_revision;
 insert into private.advanced_exam_grade_audit(attempt_id,educator_id,action,revision,changes) values(t.id,auth.uid(),'draft',t.grading_revision,jsonb_build_object('question',q.id,'marks',p_marks,'feedback',p_feedback));
 return jsonb_build_object('status','saved','revision',t.grading_revision);
end $$;
create function public.commit_advanced_grades(p_attempt uuid,p_revision integer,p_confirmed boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype; total numeric; changes jsonb;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and submitted_at is not null for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into strict e from private.advanced_exams where id=t.exam_id;
 if not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if t.grading_completed_at is not null then return jsonb_build_object('status','locked');end if;
 if t.grading_revision is distinct from p_revision then return jsonb_build_object('status','conflict');end if;
 if p_confirmed is distinct from true or t.grading_revision>=2147483647 or clock_timestamp()<e.closes_at then return jsonb_build_object('status','invalid');end if;
 if exists(select 1 from private.advanced_exam_answers a where a.attempt_id=t.id and a.marks is null and not exists(select 1 from private.advanced_exam_grade_drafts d where d.attempt_id=t.id and d.question_id=a.question_id)) then return jsonb_build_object('status','incomplete');end if;
 select coalesce(jsonb_agg(jsonb_build_object('question',d.question_id,'marks',d.marks,'feedback',d.feedback,'author',d.educator_id)),'[]'::jsonb) into changes from private.advanced_exam_grade_drafts d where d.attempt_id=t.id;
 update private.advanced_exam_answers a set marks=d.marks,grading_feedback=d.feedback from private.advanced_exam_grade_drafts d where a.attempt_id=t.id and d.attempt_id=a.attempt_id and d.question_id=a.question_id and a.marks is null;
 if exists(select 1 from private.advanced_exam_answers a where a.attempt_id=t.id and a.marks is null) then raise exception 'Incomplete grades';end if;
 select sum(a.marks) into total from private.advanced_exam_answers a where a.attempt_id=t.id;
 if total is null then raise exception 'Empty attempt';end if;
 update private.advanced_exam_attempts set score=case when e.floor_at_zero then greatest(0,total) else total end,grading_completed_at=clock_timestamp(),grading_revision=grading_revision+1 where id=t.id returning grading_revision into t.grading_revision;
 insert into private.advanced_exam_grade_audit(attempt_id,educator_id,action,revision,changes) values(t.id,auth.uid(),'commit',t.grading_revision,changes);
 delete from private.advanced_exam_grade_drafts where attempt_id=t.id;
 return jsonb_build_object('status','committed','revision',t.grading_revision);
end $$;
revoke all on function public.advanced_grading_queue(uuid,uuid),public.advanced_grading_detail(uuid),public.save_advanced_grade_draft(uuid,integer,uuid,numeric,text),public.commit_advanced_grades(uuid,integer,boolean) from public,anon,authenticated,service_role;
-- No grants. Require database-level admitted-session enforcement before activation.
-- Committed grades are immutable pending a separately audited correction workflow.

-- Candidate after manual grading. No grants until admitted-session enforcement and tests.

alter table private.advanced_exams add column results_released_at timestamptz;
create table private.advanced_exam_result_audit(exam_id uuid primary key references private.advanced_exams(id), educator_id uuid not null references public.profiles(id), released_at timestamptz not null);
alter table private.advanced_exam_result_audit enable row level security;
revoke all on private.advanced_exam_result_audit from public,anon,authenticated;
create function public.release_advanced_exam_results(p_exam uuid,p_confirmed boolean) returns text language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_exam for update;
 if not found or not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if e.results_released_at is not null then return 'released';end if;
 if p_confirmed is distinct from true or e.lifecycle<>'published' or clock_timestamp()<e.closes_at then return 'invalid';end if;
 if not exists(select 1 from private.advanced_exam_attempts t where t.exam_id=e.id) then return 'incomplete';end if;
 if exists(select 1 from private.advanced_exam_attempts t where t.exam_id=e.id and (t.submitted_at is null or t.score is null or exists(select 1 from private.advanced_exam_answers a where a.attempt_id=t.id and a.marks is null))) then return 'incomplete';end if;
 update private.advanced_exams set results_released_at=clock_timestamp() where id=e.id returning results_released_at into e.results_released_at;
 insert into private.advanced_exam_result_audit values(e.id,auth.uid(),e.results_released_at);
 return 'released';
end $$;
create function public.my_advanced_results(p_after uuid default null) returns table(id uuid,exam_id uuid,title text,score numeric,maximum numeric,released_at timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id,e.id,e.title,t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),e.results_released_at
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.has_admitted_session() and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null and (p_after is null or t.id>p_after) order by t.id limit 51
$$;
create function public.my_advanced_scorecard(p_attempt uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'exam_id',e.id,'series_id',e.series_id,'title',e.title,'score',t.score,'questions',coalesce((select jsonb_agg(jsonb_build_object('position',q.position,'maximum',q.marks,'awarded',a.marks,'feedback',a.grading_feedback) order by q.position) from private.advanced_exam_answers a join private.advanced_exam_questions q on q.id=a.question_id and q.exam_id=e.id where a.attempt_id=t.id),'[]'::jsonb))
 from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
 where private.has_admitted_session() and t.id=p_attempt and t.student_id=auth.uid() and private.can_access_advanced_free_exam(e.id) and e.results_released_at is not null and t.submitted_at is not null and t.score is not null
$$;
create function public.advanced_exam_statistics(p_exam uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_exam;
 if not found or not private.assessment_teacher(e.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 return (select jsonb_build_object('attempts',count(*),'submitted',count(*) filter(where submitted_at is not null),'graded',count(score),'average',round(avg(score),2),'maximum',(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),'released',e.results_released_at is not null) from private.advanced_exam_attempts where exam_id=e.id);
end $$;
-- Private rank only: no names, IDs or other students' scores returned.
-- One attempt per student; score-only competition ranking with shared ties.
create function public.my_advanced_exam_rank(p_exam uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare own_score numeric;
begin
 if private.has_admitted_session() is distinct from true or not private.can_access_advanced_free_exam(p_exam) or not exists(select 1 from private.advanced_exams e where e.id=p_exam and e.results_released_at is not null) then return null;end if;
 select t.score into own_score from private.advanced_exam_attempts t where t.exam_id=p_exam and t.student_id=auth.uid() and t.submitted_at is not null;
 if own_score is null then return null;end if;
 return (select jsonb_build_object('rank',1+count(*) filter(where t.score>own_score),'participants',count(*)) from private.advanced_exam_attempts t where t.exam_id=p_exam and t.submitted_at is not null and t.score is not null);
end $$;
revoke all on function public.release_advanced_exam_results(uuid,boolean),public.my_advanced_results(uuid),public.my_advanced_scorecard(uuid),public.advanced_exam_statistics(uuid),public.my_advanced_exam_rank(uuid) from public,anon,authenticated,service_role;
-- Private exam rank pilot only; staff test exclusion must be integrated before activation.
-- Later release must freeze ranking eligibility and prevent grade edits after publication.

-- Candidate after results; corrections allowed before release only.

alter table private.advanced_exam_grade_audit drop constraint advanced_exam_grade_audit_action_check;
alter table private.advanced_exam_grade_audit add check(action in ('draft','commit','correction'));
create function public.correct_advanced_grade(p_attempt uuid,p_question uuid,p_revision integer,p_marks numeric,p_feedback text,p_reason text,p_confirmed boolean) returns text language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype; t private.advanced_exam_attempts%rowtype; a private.advanced_exam_answers%rowtype; maximum numeric; total numeric;
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 -- Match result publication lock order: exam first, attempt second.
 select x.* into e from private.advanced_exams x join private.advanced_exam_attempts y on y.exam_id=x.id where y.id=p_attempt for update of x;
 if not found or private.assessment_teacher(e.batch_id) is distinct from true then raise exception 'Not authorized' using errcode='42501';end if;
 if e.results_released_at is not null then return 'locked';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and exam_id=e.id for update;
 if not found or t.grading_completed_at is null or t.submitted_at is null then return 'locked';end if;
 if t.grading_revision is distinct from p_revision then return 'conflict';end if;
 select q.marks into maximum from private.advanced_exam_questions q where q.id=p_question and q.exam_id=e.id and q.kind='written';
 if not found or p_marks is null or p_marks::text in ('NaN','Infinity','-Infinity') or p_marks<0 or p_marks>maximum or p_marks<>round(p_marks,2) or p_confirmed is distinct from true or p_reason is null or char_length(trim(p_reason)) not between 10 and 1000 or p_feedback is null or char_length(p_feedback)>2000 or t.grading_revision>=2147483647 then return 'invalid';end if;
 select * into a from private.advanced_exam_answers where attempt_id=t.id and question_id=p_question;
 if not found or a.marks is null then return 'invalid';end if;
 update private.advanced_exam_answers set marks=p_marks,grading_feedback=p_feedback where attempt_id=t.id and question_id=p_question;
 select sum(marks) into total from private.advanced_exam_answers where attempt_id=t.id;
 update private.advanced_exam_attempts set score=case when e.floor_at_zero then greatest(0,total) else total end,grading_revision=grading_revision+1 where id=t.id;
 insert into private.advanced_exam_grade_audit(attempt_id,educator_id,action,revision,changes) values(t.id,auth.uid(),'correction',t.grading_revision+1,jsonb_build_object('question',p_question,'old_marks',a.marks,'old_feedback',a.grading_feedback,'new_marks',p_marks,'new_feedback',p_feedback,'reason',trim(p_reason)));
 return 'corrected';
end $$;
revoke all on function public.correct_advanced_grade(uuid,uuid,integer,numeric,text,text,boolean) from public,anon,authenticated,service_role;

-- Candidate after advanced-exam-results. No execution grants.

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

-- Candidate after ranking snapshots. No grants.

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

-- Candidate after attachment and grading foundations.

create function public.sb_finalize_expired_advanced_attempts() returns integer language plpgsql security definer set search_path='' as $$
declare t record; n integer:=0;
begin
 for t in select id from private.advanced_exam_attempts where submitted_at is null and deadline<=clock_timestamp() order by deadline limit 25 for update skip locked loop
 perform private.finalize_advanced_attempt(t.id);n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.sb_finalize_expired_advanced_attempts() from public,anon,authenticated,service_role;

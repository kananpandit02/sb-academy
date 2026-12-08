-- Unapplied candidate after advanced-exam-attachments.sql.
-- Replacement stages a new immutable object; the prior ready attachment stays active
-- until the replacement is verified and atomically promoted. No API grants.
begin;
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
commit;

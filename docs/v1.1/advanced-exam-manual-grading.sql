-- Unapplied candidate after advanced-exam-attachment-operations.
-- Private drafts; committing grades does not publish student results.
begin;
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
commit;

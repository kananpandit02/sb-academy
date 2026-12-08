-- Candidate only: after advanced question storage, series management and independent enrollment.
-- Separate from the legacy integer-score engine. No student access or RPC grants yet.
begin;
create table private.advanced_exams(
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.batches(id),
 series_id uuid references public.test_series(id),
 source_set_id uuid not null references private.advanced_question_sets(id),
 source_revision integer not null check(source_revision>0),
 created_by uuid not null references public.profiles(id),
 title text not null check(char_length(trim(title)) between 1 and 200),
 opens_at timestamptz not null,
 closes_at timestamptz not null,
 duration_minutes integer not null check(duration_minutes between 1 and 240),
 lifecycle text not null default 'draft' check(lifecycle in ('draft','published','archived')),
 access_model text not null default 'free' check(access_model in ('free','premium')),
 negative_marking boolean not null default false,
 floor_at_zero boolean not null default false,
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 check(closes_at>=opens_at+make_interval(mins=>duration_minutes))
);
create index advanced_exam_batch_idx on private.advanced_exams(batch_id,id);
create index advanced_exam_series_idx on private.advanced_exams(series_id,id) where series_id is not null;
-- Immutable snapshots with independent identifiers. Source revisions never mutate an exam.
create table private.advanced_exam_questions(
 id uuid primary key default gen_random_uuid(),
 exam_id uuid not null references private.advanced_exams(id),
 source_question_id uuid not null references private.advanced_questions(id),
 position integer not null check(position between 1 and 100),
 kind text not null check(kind in ('single','multiple','boolean','numeric','blank','matching','written')),
 prompt text not null,
 marks numeric(5,2) not null check(marks between 0.01 and 100),
 negative_marks numeric(5,2) not null check(negative_marks between 0 and marks),
 options jsonb,
 right_options jsonb,
 partial_credit boolean not null,
 math boolean not null,
 unique(exam_id,position),
 unique(exam_id,source_question_id)
);
create table private.advanced_exam_keys(
 question_id uuid primary key references private.advanced_exam_questions(id),
 answer_key jsonb not null
);
create table private.advanced_exam_audit(
 id bigint generated always as identity primary key,
 exam_id uuid not null references private.advanced_exams(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('create','publish','archive')),
 created_at timestamptz not null default now()
);
alter table private.advanced_exams enable row level security;
alter table private.advanced_exam_questions enable row level security;
alter table private.advanced_exam_keys enable row level security;
alter table private.advanced_exam_audit enable row level security;
revoke all on private.advanced_exams,private.advanced_exam_questions,private.advanced_exam_keys,private.advanced_exam_audit from public,anon,authenticated;
create function public.create_advanced_exam_draft(p_batch uuid,p_series uuid,p_set uuid,p_source_revision integer,p_title text,p_open timestamptz,p_close timestamptz,p_duration integer,p_negative boolean default false,p_floor boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; source private.advanced_question_sets%rowtype; eid uuid; q record; qid uuid; n integer:=0;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_open is null or p_close is null or not isfinite(p_open) or not isfinite(p_close) or p_duration is null or p_duration not between 1 and 240 or p_open<=clock_timestamp() or p_close<p_open+make_interval(mins=>p_duration) or p_negative is null or p_floor is null then raise exception 'Invalid exam schedule or settings' using errcode='22023';end if;
 -- Batch then series then collection lock order for new exam authoring.
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if p_series is not null then
 perform 1 from public.test_series s where s.id=p_series and s.batch_id=p_batch and s.lifecycle in ('draft','published') and s.access_model='free' for share;
 if not found then raise exception 'Series unavailable' using errcode='42501';end if;
 end if;
 select * into source from private.advanced_question_sets where id=p_set and educator_id=actor and archived_at is null for share;
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;
 if source.revision is distinct from p_source_revision then raise exception 'Collection changed' using errcode='40001';end if;
 if (select count(*) from private.advanced_exams where batch_id=p_batch)>=200 then raise exception 'Batch exam quota';end if;
 insert into private.advanced_exams(batch_id,series_id,source_set_id,source_revision,created_by,title,opens_at,closes_at,duration_minutes,negative_marking,floor_at_zero)
 values(p_batch,p_series,source.id,source.revision,actor,trim(p_title),p_open,p_close,p_duration,p_negative,p_floor) returning id into eid;
 for q in select aq.*,k.answer_key from private.advanced_questions aq join private.advanced_question_keys k on k.question_id=aq.id where aq.set_id=source.id order by aq.position loop
 n:=n+1;
 insert into private.advanced_exam_questions(exam_id,source_question_id,position,kind,prompt,marks,negative_marks,options,right_options,partial_credit,math)
 values(eid,q.id,q.position,q.kind,q.prompt,q.marks,case when p_negative then q.negative_marks else 0 end,q.options,q.right_options,q.partial_credit,q.math) returning id into qid;
 insert into private.advanced_exam_keys(question_id,answer_key) values(qid,q.answer_key);
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_questions where set_id=source.id) then raise exception 'Incomplete collection' using errcode='22023';end if;
 insert into private.advanced_exam_audit(exam_id,actor_id,action) values(eid,actor,'create');
 return eid;
end $$;
revoke all on function public.create_advanced_exam_draft(uuid,uuid,uuid,integer,text,timestamptz,timestamptz,integer,boolean,boolean) from public,anon,authenticated;
-- No publication RPC or student-facing read path in this stage.
-- Series archival must account for advanced exams before publication can activate.
-- Quota is a conservative pilot bound, not a measured capacity guarantee.
commit;

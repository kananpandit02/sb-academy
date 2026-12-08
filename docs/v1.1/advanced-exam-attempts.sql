-- Candidate only; after advanced-exam-management and independent-series-enrollment.
-- No student grants until save/submit/session enforcement and isolated tests are ready.
begin;
create table private.advanced_exam_attempts(
 id uuid primary key default gen_random_uuid(),
 exam_id uuid not null references private.advanced_exams(id),
 student_id uuid not null references public.profiles(id),
 started_at timestamptz not null,
 deadline timestamptz not null,
 submitted_at timestamptz,
 revision integer not null default 1 check(revision>0),
 score numeric(9,2),
 unique(exam_id,student_id),
 unique(id,exam_id),
 check(deadline>started_at),
 check(submitted_at is null or submitted_at>=started_at)
);
create index advanced_attempt_student_idx on private.advanced_exam_attempts(student_id,exam_id);
alter table private.advanced_exam_questions add constraint advanced_exam_question_exam_unique unique(id,exam_id);
create table private.advanced_exam_answers(
 attempt_id uuid not null,
 exam_id uuid not null,
 question_id uuid not null,
 answer jsonb not null,
 marks numeric(5,2),
 updated_at timestamptz not null default now(),
 primary key(attempt_id,question_id),
 foreign key(attempt_id,exam_id) references private.advanced_exam_attempts(id,exam_id),
 foreign key(question_id,exam_id) references private.advanced_exam_questions(id,exam_id)
);
alter table private.advanced_exam_attempts enable row level security;
alter table private.advanced_exam_answers enable row level security;
revoke all on private.advanced_exam_attempts,private.advanced_exam_answers from public,anon,authenticated;
create function private.can_access_advanced_free_exam(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.advanced_exams e
 where e.id=p_id and e.lifecycle='published' and e.access_model='free'
 and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active')
 and (e.series_id is null or exists(select 1 from public.test_series s where s.id=e.series_id and s.batch_id=e.batch_id and s.lifecycle='published' and s.access_model='free'))
 and (private.assessment_student(e.batch_id) or exists(select 1 from public.test_series_enrollments n where n.series_id=e.series_id and n.student_id=auth.uid())))
$$;
create function public.start_advanced_exam(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype; actor uuid:=auth.uid(); aid uuid; stamp timestamptz;
begin
 if actor is null then raise exception 'Not authorized' using errcode='42501';end if;
 -- Serialize starts per student; later session migration must enforce one active exam across engines.
 perform 1 from public.profiles p where p.id=actor and p.role='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_id for share;
 if not found or not private.can_access_advanced_free_exam(p_id) then raise exception 'Not authorized' using errcode='42501';end if;
 select id into aid from private.advanced_exam_attempts where exam_id=p_id and student_id=actor;
 if found then return aid;end if;
 stamp:=clock_timestamp();
 if stamp<e.opens_at or stamp>=e.closes_at then raise exception 'Exam unavailable' using errcode='22023';end if;
 if exists(select 1 from private.advanced_exam_attempts t where t.student_id=actor and t.submitted_at is null and t.deadline>stamp) then raise exception 'Another advanced exam is active' using errcode='55000';end if;
 insert into private.advanced_exam_attempts(exam_id,student_id,started_at,deadline)
 values(e.id,actor,stamp,least(e.closes_at,stamp+make_interval(mins=>e.duration_minutes))) returning id into aid;
 return aid;
end $$;
-- Explicit allowlist; never return keys, marks awarded, or source collection identifiers.
create function public.read_advanced_attempt(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype; stamp timestamptz;
begin
 select * into t from private.advanced_exam_attempts where id=p_attempt and student_id=auth.uid();
 if not found or not private.can_access_advanced_free_exam(t.exam_id) then raise exception 'Not authorized' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=t.exam_id;
 stamp:=clock_timestamp();
 return jsonb_build_object('id',t.id,'exam_id',e.id,'title',e.title,'deadline',t.deadline,'server_now',stamp,'submitted_at',t.submitted_at,'revision',t.revision,
 'questions',case when t.submitted_at is null and stamp<t.deadline then
 coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'position',q.position,'kind',q.kind,'prompt',q.prompt,'marks',q.marks,'negativeMarks',q.negative_marks,'options',q.options,'rightOptions',q.right_options,'partialCredit',q.partial_credit,'math',q.math) order by q.position) from private.advanced_exam_questions q where q.exam_id=e.id),'[]'::jsonb) else '[]'::jsonb end,
 'answers',case when t.submitted_at is null and stamp<t.deadline then coalesce((select jsonb_object_agg(a.question_id::text,a.answer) from private.advanced_exam_answers a where a.attempt_id=t.id),'{}'::jsonb) else '{}'::jsonb end);
end $$;
revoke all on function private.can_access_advanced_free_exam(uuid),public.start_advanced_exam(uuid),public.read_advanced_attempt(uuid) from public,anon,authenticated;
-- Next: strict answer validation, optimistic save revisions, expiry finalization, session binding,
-- student catalog, submission/scoring, release and cross-engine active attempt enforcement.
commit;

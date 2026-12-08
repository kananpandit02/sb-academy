-- Candidate only; after advanced-exam-management and independent-series-enrollment.
-- No student grants until save/submit/session enforcement and isolated tests are ready.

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

-- Candidate only; requires advanced-exam-attempts.sql.
-- JSON null clears a response. Missing keys leave existing responses unchanged.

create function private.valid_advanced_exam_answer(p_kind text,p_options jsonb,p_answer jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare n integer; item jsonb; chosen integer[]:=array[]::integer[]; v integer;
begin
 if p_answer is null then return false;end if;
 if p_answer='null'::jsonb then return true;end if;
 case p_kind
 when 'single' then
 if jsonb_typeof(p_answer)<>'number' or (p_answer#>>'{}') !~ '^[0-9]{1,2}$' then return false;end if;
 return (p_answer#>>'{}')::integer<jsonb_array_length(p_options);
 when 'multiple' then
 return private.valid_advanced_indices(p_answer,jsonb_array_length(p_options),0,jsonb_array_length(p_options));
 when 'boolean' then return jsonb_typeof(p_answer)='boolean';
 when 'numeric' then
 if jsonb_typeof(p_answer)<>'number' then return false;end if;
 return abs((p_answer#>>'{}')::numeric)<=1e15;
 when 'blank' then return jsonb_typeof(p_answer)='string' and char_length(p_answer#>>'{}')<=1000;
 when 'written' then return jsonb_typeof(p_answer)='string' and char_length(p_answer#>>'{}')<=20000;
 when 'matching' then
 if jsonb_typeof(p_answer)<>'array' then return false;end if;
 n:=jsonb_array_length(p_options);
 if jsonb_array_length(p_answer)<>n then return false;end if;
 for item in select value from jsonb_array_elements(p_answer) loop
 if item='null'::jsonb then continue;end if;
 if jsonb_typeof(item)<>'number' or (item#>>'{}') !~ '^[0-9]{1,2}$' then return false;end if;
 v:=(item#>>'{}')::integer;
 if v>=n or v=any(chosen) then return false;end if;
 chosen:=array_append(chosen,v);
 end loop;
 return true;
 else return false;
 end case;
end $$;
create function public.save_advanced_exam_answers(p_attempt uuid,p_revision integer,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; q record; item record; stamp timestamptz; changed boolean:=false;
begin
 if auth.uid() is null then raise exception 'Not authorized' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found or not private.can_access_advanced_free_exam(t.exam_id) then raise exception 'Not authorized' using errcode='42501';end if;
 stamp:=clock_timestamp();
 if t.submitted_at is not null then return jsonb_build_object('status','submitted');end if;
 if stamp>=t.deadline then return jsonb_build_object('status','expired','server_now',stamp);end if;
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if t.revision>=2147483647 then return jsonb_build_object('status','unavailable');end if;
 if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text)>1000000 then return jsonb_build_object('status','invalid');end if;
 if (select count(*) from jsonb_each(p_answers))>100 then return jsonb_build_object('status','invalid');end if;
 -- Validate the entire patch before any write; reject foreign/unknown question IDs.
 for item in select key,value from jsonb_each(p_answers) loop
 if item.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','invalid');end if;
 select id,kind,options into q from private.advanced_exam_questions where id=item.key::uuid and exam_id=t.exam_id;
 if not found or private.valid_advanced_exam_answer(q.kind,q.options,item.value) is distinct from true then return jsonb_build_object('status','invalid');end if;
 end loop;
 -- Recheck deadline after validation. Late patches never overwrite saved answers.
 stamp:=clock_timestamp();
 if stamp>=t.deadline then return jsonb_build_object('status','expired','server_now',stamp);end if;
 for item in select key,value from jsonb_each(p_answers) loop
 if item.value='null'::jsonb then
 delete from private.advanced_exam_answers where attempt_id=t.id and question_id=item.key::uuid;
 if found then changed:=true;end if;
 else
 insert into private.advanced_exam_answers(attempt_id,exam_id,question_id,answer,updated_at)
 values(t.id,t.exam_id,item.key::uuid,item.value,stamp)
 on conflict(attempt_id,question_id) do update set answer=excluded.answer,updated_at=excluded.updated_at
 where private.advanced_exam_answers.answer is distinct from excluded.answer;
 if found then changed:=true;end if;
 end if;
 end loop;
 if changed then update private.advanced_exam_attempts set revision=revision+1 where id=t.id returning revision into t.revision;end if;
 return jsonb_build_object('status','saved','revision',t.revision,'server_now',stamp,'deadline',t.deadline);
end $$;
revoke all on function private.valid_advanced_exam_answer(text,jsonb,jsonb),public.save_advanced_exam_answers(uuid,integer,jsonb) from public,anon,authenticated;
-- No scoring, expiry finalization, or API grants in this candidate.
-- Before activation: enforce admitted session on all exam RPCs; test numeric and Unicode
-- boundaries, invalid whole-patch rollback, competing revisions, late writes and clear/retry.

-- Candidate only; requires advanced-exam-autosave.sql.
-- All evaluation uses private immutable snapshots. No score is returned to a student here.

create function private.score_advanced_exam_answer(p_kind text,p_options jsonb,p_key jsonb,p_answer jsonb,p_marks numeric,p_negative numeric,p_partial boolean)
returns numeric language plpgsql immutable set search_path='' as $$
declare fraction numeric:=0; hits integer; wrong integer; n integer; k integer; chosen integer;
begin
 if p_answer is null or p_answer='null'::jsonb then return 0;end if;
 if private.valid_advanced_exam_answer(p_kind,p_options,p_answer) is distinct from true then raise exception 'Invalid stored answer' using errcode='22023';end if;
 if jsonb_typeof(p_answer)='string' and (p_answer#>>'{}') ~ '^[[:space:]]*$' then return 0;end if;
 if p_kind='written' then return null;end if;
 case p_kind
 when 'single','boolean' then fraction:=case when p_answer=p_key then 1 else 0 end;
 when 'numeric' then
 -- Decimal comparison is authoritative; no floating-point tolerance expansion.
 fraction:=case when abs((p_answer#>>'{}')::numeric-(p_key->>'value')::numeric)<=(p_key->>'tolerance')::numeric then 1 else 0 end;
 when 'blank' then
 fraction:=case when exists(select 1 from jsonb_array_elements_text(p_key) x where normalize(regexp_replace(x,'^[[:space:]]+|[[:space:]]+$','','g'))=normalize(regexp_replace(p_answer#>>'{}','^[[:space:]]+|[[:space:]]+$','','g'))) then 1 else 0 end;
 when 'multiple' then
 n:=jsonb_array_length(p_options);k:=jsonb_array_length(p_key);chosen:=jsonb_array_length(p_answer);
 if chosen=0 then return 0;end if;
 select count(*) into hits from jsonb_array_elements(p_answer) a(value) where exists(select 1 from jsonb_array_elements(p_key) b(value) where b.value=a.value);
 wrong:=chosen-hits;
 if hits=k and wrong=0 then fraction:=1;
 elsif p_partial then fraction:=greatest(0,hits::numeric/k-case when n>k then wrong::numeric/(n-k) else 0 end);
 end if;
 when 'matching' then
 n:=jsonb_array_length(p_key);
 select count(*) filter(where a.value<>'null'::jsonb),count(*) filter(where a.value=b.value) into chosen,hits
 from jsonb_array_elements(p_answer) with ordinality a(value,i) join jsonb_array_elements(p_key) with ordinality b(value,i) on a.i=b.i;
 if chosen=0 then return 0;end if;
 if hits=n then fraction:=1;elsif p_partial then fraction:=hits::numeric/n;end if;
 else raise exception 'Unknown question type' using errcode='22023';
 end case;
 return case when fraction>0 then round(least(1,fraction)*p_marks,2) else -p_negative end;
end $$;
-- Finalize only while holding the attempt lock. Reusable by educator expiry processing later.
create function private.finalize_advanced_attempt(p_attempt uuid)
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
 m:=private.score_advanced_exam_answer(q.kind,q.options,q.answer_key,a,q.marks,q.negative_marks,q.partial_credit);
 if m is null then pending:=pending+1;else total:=total+m;end if;
 insert into private.advanced_exam_answers(attempt_id,exam_id,question_id,answer,marks)
 values(t.id,t.exam_id,q.id,a,m) on conflict(attempt_id,question_id) do update set marks=excluded.marks;
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_exam_questions where exam_id=t.exam_id) then raise exception 'Incomplete exam snapshot';end if;
 update private.advanced_exam_attempts set submitted_at=clock_timestamp(),score=case when pending>0 then null when e.floor_at_zero then greatest(0,total) else total end where id=t.id;
end $$;
create function public.submit_advanced_exam(p_attempt uuid,p_revision integer,p_answers jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; saved jsonb;
begin
 if auth.uid() is null then raise exception 'Not authorized' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found or not private.can_access_advanced_free_exam(t.exam_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if t.submitted_at is not null then return jsonb_build_object('status','submitted');end if;
 if clock_timestamp()<t.deadline then
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if p_answers is not null then
 saved:=public.save_advanced_exam_answers(t.id,p_revision,p_answers);
 if saved->>'status' not in ('saved','expired') then return saved;end if;
 end if;
 end if;
 -- After expiry only previously saved responses count. Finalization and scoring are atomic.
 perform private.finalize_advanced_attempt(t.id);
 return jsonb_build_object('status','submitted');
end $$;
revoke all on function private.score_advanced_exam_answer(text,jsonb,jsonb,jsonb,numeric,numeric,boolean),private.finalize_advanced_attempt(uuid),public.submit_advanced_exam(uuid,integer,jsonb) from public,anon,authenticated;
-- Before activation: align JS reference scorer with exact decimal numeric boundaries and
-- PostgreSQL whitespace/rounding; add parity tests, manual grade/release, session guards.
-- No student grants, score disclosure or published result changes in this candidate.

-- Candidate only; requires advanced-exam-submission.sql.

create function public.student_advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,title text,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,attempt_id uuid,deadline timestamptz,submitted_at timestamptz,server_now timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select e.id,e.title,e.opens_at,e.closes_at,e.duration_minutes,t.id,t.deadline,t.submitted_at,statement_timestamp()
 from private.advanced_exams e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 where private.can_access_advanced_free_exam(e.id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
revoke all on function public.student_advanced_exam_catalog(uuid) from public,anon,authenticated;
-- No grants until session binding and isolated tests pass.

-- Candidate only; after independent-series-enrollment and the legacy 017/018 migrations.
-- Never broaden batch membership; all access is scoped to an assessment.

create function private.can_access_free_assessment(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assessments a where a.id=p_id and a.published and a.access_model='free'
 and (a.series_id is null or exists(select 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle='published' and s.access_model='free'))
 and (private.assessment_student(a.batch_id) or private.has_independent_free_test_access(a.id)))
$$;
revoke all on function private.can_access_free_assessment(uuid) from public,anon,authenticated;
grant execute on function private.can_access_free_assessment(uuid) to authenticated;
-- Permissive policies supplement original batch policies; existing restrictive policies
-- must also allow exact independent enrollment.
drop policy assessment_series_lifecycle_read on public.assessments;
create policy assessment_series_lifecycle_read on public.assessments as restrictive for select to authenticated using(
 private.assessment_teacher(batch_id) or private.can_access_free_assessment(id)
);
create policy independent_exam_read on public.assessments for select to authenticated using(private.can_access_free_assessment(id));
create policy independent_attempt_read on public.assessment_attempts for select to authenticated using(student_id=auth.uid() and private.can_access_free_assessment(assessment_id));
create policy independent_question_read on public.assessment_questions for select to authenticated using(
 private.can_access_free_assessment(assessment_id) and exists(select 1 from public.assessment_attempts t where t.assessment_id=assessment_questions.assessment_id and t.student_id=auth.uid())
);
-- Existing answers_read policy follows own visible attempt. Grade columns remain revoked.
create policy independent_series_read on public.test_series for select to authenticated using(
 lifecycle='published' and access_model='free' and exists(select 1 from public.test_series_enrollments e where e.series_id=test_series.id and e.student_id=auth.uid())
);
create or replace function public.start_assessment(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; v uuid;
begin
 select * into a from public.assessments where id=p_id and published for share;
 if not found or not private.can_access_free_assessment(a.id) then raise exception 'Not authorized' using errcode='42501';end if;
 if a.series_id is not null then
 perform 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle='published' and s.access_model='free' for share;
 if not found then raise exception 'Series unavailable' using errcode='42501';end if;
 end if;
 select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid();
 if v is not null then return v;end if;
 if clock_timestamp()<a.opens_at or clock_timestamp()>=a.closes_at then raise exception 'Exam unavailable';end if;
 insert into public.assessment_attempts(assessment_id,student_id,deadline) values(p_id,auth.uid(),least(a.closes_at,clock_timestamp()+make_interval(mins=>a.duration_minutes))) on conflict do nothing returning id into v;
 if v is null then select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid();else insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_start',v);end if;
 return v;
end $$;
create or replace function public.save_assessment_answers(p_attempt uuid,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; b uuid; q record; v text;
begin
 select * into t from public.assessment_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select batch_id into b from public.assessments where id=t.assessment_id;
 if not private.can_access_free_assessment(t.assessment_id) then raise exception 'Not authorized' using errcode='42501'; end if;
 if t.submitted_at is not null or clock_timestamp()>=t.deadline then return false; end if;
 if p_answers is null or jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>1100000 then raise exception 'Invalid answers'; end if;
 for q in select id from public.assessment_questions where assessment_id=t.assessment_id loop
 if p_answers ? q.id::text then
 v:=p_answers->>q.id::text;
 if v is null or char_length(v)>10000 then raise exception 'Invalid answer'; end if;
 insert into public.assessment_answers(attempt_id,question_id,answer,marks) values(t.id,q.id,v,null) on conflict(attempt_id,question_id) do update set answer=excluded.answer;
 end if;
 end loop;
 return true;
end $$;
create or replace function public.submit_assessment(p_attempt uuid,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; b uuid; q record; answer text;
begin
 select * into t from public.assessment_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select batch_id into b from public.assessments where id=t.assessment_id;
 if not private.can_access_free_assessment(t.assessment_id) then raise exception 'Not authorized' using errcode='42501'; end if;
 if t.submitted_at is not null then return true; end if;
 if clock_timestamp()>=t.deadline then p_answers:=null; end if;
 if p_answers is not null and (jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>1100000) then raise exception 'Invalid answers'; end if;
 for q in select aq.id,aq.marks,k.correct_index from public.assessment_questions aq join private.assessment_keys k on k.question_id=aq.id where aq.assessment_id=t.assessment_id loop
 answer:=case when p_answers is null then coalesce((select aa.answer from public.assessment_answers aa where aa.attempt_id=t.id and aa.question_id=q.id),'') else coalesce(p_answers->>q.id::text,'') end;
 insert into public.assessment_answers(attempt_id,question_id,answer,marks) values(t.id,q.id,answer,case when q.correct_index is null then null when answer=q.correct_index::text then q.marks else 0 end) on conflict(attempt_id,question_id) do update set answer=excluded.answer,marks=excluded.marks;
 end loop;
 update public.assessment_attempts set submitted_at=clock_timestamp(),score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_submit',t.id);return true;
end $$;
create or replace function public.visible_assessment_scores() returns table(attempt_id uuid,score integer)
language sql stable security definer set search_path='' as $$
 select t.id,t.score from public.assessment_attempts t join public.assessments a on a.id=t.assessment_id
 where private.assessment_teacher(a.batch_id) or (t.student_id=auth.uid() and private.can_access_free_assessment(a.id) and a.results_released_at is not null)
$$;
create or replace function public.visible_answer_marks() returns table(attempt_id uuid,question_id uuid,marks integer)
language sql stable security definer set search_path='' as $$
 select x.attempt_id,x.question_id,x.marks from public.assessment_answers x join public.assessment_attempts t on t.id=x.attempt_id join public.assessments a on a.id=t.assessment_id
 where private.assessment_teacher(a.batch_id) or (t.student_id=auth.uid() and private.can_access_free_assessment(a.id) and a.results_released_at is not null)
$$;
create or replace function public.student_performance() returns table(assessment_id uuid,title text,score integer,total bigint,released_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,t.score,(select sum(q.marks) from public.assessment_questions q where q.assessment_id=a.id),a.results_released_at
 from public.assessment_attempts t join public.assessments a on a.id=t.assessment_id
 where t.student_id=auth.uid() and private.can_access_free_assessment(a.id) and a.results_released_at is not null and t.score is not null
 order by a.results_released_at desc
$$;
-- No enrollment RPC grants yet. Explicit discoverability, admission limits and session/device
-- enforcement must be integrated before enabling independent enrollment.
-- Test all policies with authenticated student JWTs, including unrelated batches, paid drafts,
-- pre-attempt questions, unreleased marks, expired autosaves and concurrent submissions.

-- Candidate only; after independent-exam-access and advanced-exam-student-catalog.
-- Shared start serialization and advanced JWT-session binding.
-- No API grants. Device admission integration and legacy direct-read policy audit remain mandatory.

alter table private.advanced_exam_attempts add column auth_session_id uuid;
create function private.exam_auth_session() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare sid text:=auth.jwt()->>'session_id'; actor uuid:=auth.uid(); result uuid;
begin
 if private.has_admitted_session() is distinct from true or actor is null or sid is null or sid !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'Session unavailable' using errcode='42501';end if;
 select s.id into result from auth.sessions s where s.id=sid::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp());
 if not found then raise exception 'Session unavailable' using errcode='42501';end if;
 return result;
end $$;
create function private.guard_exam_start() returns trigger
language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
 if new.student_id is distinct from auth.uid() then raise exception 'Not authorized' using errcode='42501';end if;
 perform 1 from public.profiles p where p.id=new.student_id and p.role='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 perform private.exam_auth_session();
 stamp:=clock_timestamp();
 if exists(select 1 from private.advanced_exam_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp)
 or exists(select 1 from public.assessment_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp) then
 raise exception 'Another examination is active' using errcode='55000';
 end if;
 return new;
end $$;
create trigger advanced_exam_start_guard before insert on private.advanced_exam_attempts for each row execute function private.guard_exam_start();
create trigger legacy_exam_start_guard before insert on public.assessment_attempts for each row execute function private.guard_exam_start();
create function private.bind_advanced_exam_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.auth_session_id:=private.exam_auth_session();
 return new;
end $$;
create trigger advanced_exam_session_bind before insert on private.advanced_exam_attempts for each row execute function private.bind_advanced_exam_session();
create function private.require_advanced_attempt_session(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.exam_auth_session();
begin
 if not exists(select 1 from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=auth.uid() and a.auth_session_id=sid) then raise exception 'Exam session unavailable' using errcode='42501';end if;
end $$;
-- Wrap existing advanced RPCs rather than duplicating scoring/validation.
alter function public.start_advanced_exam(uuid) set schema private;
alter function private.start_advanced_exam(uuid) rename to start_advanced_exam_internal;
alter function public.read_advanced_attempt(uuid) set schema private;
alter function private.read_advanced_attempt(uuid) rename to read_advanced_attempt_internal;
alter function public.save_advanced_exam_answers(uuid,integer,jsonb) set schema private;
alter function private.save_advanced_exam_answers(uuid,integer,jsonb) rename to save_advanced_exam_answers_internal;
alter function public.submit_advanced_exam(uuid,integer,jsonb) set schema private;
alter function private.submit_advanced_exam(uuid,integer,jsonb) rename to submit_advanced_exam_internal;
create function public.start_advanced_exam(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 perform private.exam_auth_session();
 aid:=private.start_advanced_exam_internal(p_id);
 perform private.require_advanced_attempt_session(aid);
 return aid;
end $$;
create function public.read_advanced_attempt(p_attempt uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.read_advanced_attempt_internal(p_attempt);
end $$;
create function public.save_advanced_exam_answers(p_attempt uuid,p_revision integer,p_answers jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.save_advanced_exam_answers_internal(p_attempt,p_revision,p_answers);
end $$;
create function public.submit_advanced_exam(p_attempt uuid,p_revision integer,p_answers jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.submit_advanced_exam_internal(p_attempt,p_revision,p_answers);
end $$;
revoke all on function private.exam_auth_session(),private.guard_exam_start(),private.bind_advanced_exam_session(),private.require_advanced_attempt_session(uuid),private.start_advanced_exam_internal(uuid),private.read_advanced_attempt_internal(uuid),private.save_advanced_exam_answers_internal(uuid,integer,jsonb),private.submit_advanced_exam_internal(uuid,integer,jsonb),public.start_advanced_exam(uuid),public.read_advanced_attempt(uuid),public.save_advanced_exam_answers(uuid,integer,jsonb),public.submit_advanced_exam(uuid,integer,jsonb) from public,anon,authenticated;
-- Existing pilot attempts with null session IDs fail closed; no silent rebinding.
-- Same-session token refresh preserves attempt access. New login needs an audited recovery policy.
-- A JWT session is not proof of a distinct physical device. Integrate admitted-session checks before grants.
-- Legacy start locking order must be reconciled to profile-first before activation; test concurrent starts,
-- service/educator expiry processing, direct table policies and sign-out/revocation.

-- Candidate only. Apply after advanced-exam-session-security.sql.
-- Recovery is a trusted backend operation, never a student-callable RPC.
-- Rebind only after the old provider session is absent or expired; no active-session takeover.

create table private.advanced_exam_recovery_audit(
 id bigint generated always as identity primary key,
 attempt_id uuid not null references private.advanced_exam_attempts(id),
 student_id uuid not null references public.profiles(id),
 old_session_id uuid not null,
 new_session_id uuid not null,
 recovered_at timestamptz not null default clock_timestamp(),
 check(old_session_id<>new_session_id)
);
alter table private.advanced_exam_recovery_audit enable row level security;
revoke all on private.advanced_exam_recovery_audit from public,anon,authenticated;
create index advanced_exam_recovery_attempt_idx on private.advanced_exam_recovery_audit(attempt_id,recovered_at);
-- Serialize session validation with recovery and subsequent mutations in the same transaction.
create or replace function private.require_advanced_attempt_session(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.exam_auth_session();
begin
 perform 1 from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=auth.uid() and a.auth_session_id=sid for update;
 if not found then raise exception 'Exam session unavailable' using errcode='42501';end if;
end $$;
create function public.sb_recover_advanced_exam(p_user uuid,p_session uuid,p_digest text,p_attempt uuid)
returns text language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; stamp timestamptz; admitted boolean;
begin
 if p_user is null or p_session is null or p_attempt is null or p_digest is null then return 'unavailable';end if;
 -- Existing trusted device validator must accept this exact verified identity and credential.
 -- Verify its SQL signature, lock ordering and revocation semantics in isolated staging.
 select public.sb_validate_device(p_user,p_session,p_digest) into admitted;
 if admitted is distinct from true then return 'unavailable';end if;
 perform 1 from public.profiles p where p.id=p_user and p.role='student' and p.status='active' for update;
 if not found then return 'unavailable';end if;
 select * into t from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=p_user for update;
 if not found or t.auth_session_id is null then return 'unavailable';end if;
 stamp:=clock_timestamp();
 if t.submitted_at is not null then return 'submitted';end if;
 if stamp>=t.deadline then return 'expired';end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>stamp)) then return 'unavailable';end if;
 if t.auth_session_id=p_session then return 'recovered';end if;
 if exists(select 1 from auth.sessions s where s.id=t.auth_session_id and s.user_id=p_user and (s.not_after is null or s.not_after>stamp)) then return 'active';end if;
 if t.revision>=2147483647 then return 'unavailable';end if;
 if (select count(*) from private.advanced_exam_recovery_audit a where a.attempt_id=t.id)>=3 then return 'limit';end if;
 -- Preserve all persisted answers and the original start/deadline.
 update private.advanced_exam_attempts set auth_session_id=p_session,revision=revision+1 where id=t.id;
 insert into private.advanced_exam_recovery_audit(attempt_id,student_id,old_session_id,new_session_id) values(t.id,p_user,t.auth_session_id,p_session);
 return 'recovered';
end $$;
revoke all on function public.sb_recover_advanced_exam(uuid,uuid,text,uuid) from public,anon,authenticated,service_role;
-- Intentionally no execute grant, even to service_role, until registry signature and security tests pass.
-- The trusted backend must derive user/session/digest internally, never from a student payload.
-- Recovery does not extend access eligibility: subsequent read/save/submit still enforce enrollment.
-- Validate old-session revocation, same-session idempotency, concurrent recovery and save,
-- unauthorized attempt IDs, expired deadlines and preservation of original answers.

-- Candidate only; after independent-series-enrollment and the legacy 017/018 migrations.
-- Never broaden batch membership; all access is scoped to an assessment.
begin;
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
commit;

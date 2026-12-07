begin;
alter table public.assessments add column results_released_at timestamptz;
-- Deny direct access to grade columns, including through PostgREST.
revoke select on public.assessment_attempts,public.assessment_answers from authenticated;
grant select(id,assessment_id,student_id,deadline,submitted_at) on public.assessment_attempts to authenticated;
grant select(attempt_id,question_id,answer) on public.assessment_answers to authenticated;
create function public.visible_assessment_scores() returns table(attempt_id uuid,score integer)
language sql stable security definer set search_path='' as $$
 select t.id,t.score from public.assessment_attempts t join public.assessments a on a.id=t.assessment_id
 where private.assessment_teacher(a.batch_id) or (t.student_id=auth.uid() and private.assessment_student(a.batch_id) and a.results_released_at is not null)
$$;
create function public.visible_answer_marks() returns table(attempt_id uuid,question_id uuid,marks integer)
language sql stable security definer set search_path='' as $$
 select x.attempt_id,x.question_id,x.marks from public.assessment_answers x join public.assessment_attempts t on t.id=x.attempt_id join public.assessments a on a.id=t.assessment_id
 where private.assessment_teacher(a.batch_id) or (t.student_id=auth.uid() and private.assessment_student(a.batch_id) and a.results_released_at is not null)
$$;
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create','material_upload','announcement_publish','assignment_create','assignment_submit','assignment_grade','assessment_create','assessment_publish','assessment_start','assessment_submit','assessment_grade','series_create','results_release','assessment_expire'));
create function public.release_assessment_results(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; t record; actor uuid;
begin
 actor:=private.require_academic_educator();
 select * into a from public.assessments where id=p_id for update;
 if not found or not private.assessment_teacher(a.batch_id) then raise exception 'Not authorized' using errcode='42501'; end if;
 if not a.published or clock_timestamp()<a.closes_at then return false; end if;
 if a.results_released_at is not null then return true; end if;
 -- Finalize abandoned attempts from their last saved answers, never accept late inputs.
 for t in select id from public.assessment_attempts where assessment_id=p_id and submitted_at is null order by id for update loop
  insert into public.assessment_answers(attempt_id,question_id,answer,marks)
  select t.id,q.id,'',case when k.correct_index is null then null else 0 end
  from public.assessment_questions q join private.assessment_keys k on k.question_id=q.id where q.assessment_id=p_id
  on conflict(attempt_id,question_id) do nothing;
  update public.assessment_answers x set marks=case when k.correct_index is null then null when x.answer=k.correct_index::text then q.marks else 0 end
  from public.assessment_questions q join private.assessment_keys k on k.question_id=q.id where x.attempt_id=t.id and x.question_id=q.id;
  update public.assessment_attempts set submitted_at=clock_timestamp(),score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
  insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assessment_expire',t.id);
 end loop;
 -- Return false without rolling back finalization so the educator can grade written answers.
 if exists(select 1 from public.assessment_attempts where assessment_id=p_id and score is null) then return false; end if;
 update public.assessments set results_released_at=clock_timestamp() where id=p_id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'results_release',p_id);
 return true;
end $$;
create function public.student_performance() returns table(assessment_id uuid,title text,score integer,total bigint,released_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,t.score,(select sum(q.marks) from public.assessment_questions q where q.assessment_id=a.id),a.results_released_at
 from public.assessment_attempts t join public.assessments a on a.id=t.assessment_id
 where t.student_id=auth.uid() and private.assessment_student(a.batch_id) and a.results_released_at is not null and t.score is not null
 order by a.results_released_at desc
$$;
revoke all on function public.visible_assessment_scores(),public.visible_answer_marks(),public.release_assessment_results(uuid),public.student_performance() from public,anon,authenticated;
grant execute on function public.visible_assessment_scores(),public.visible_answer_marks(),public.release_assessment_results(uuid),public.student_performance() to authenticated;
create or replace function public.grade_assessment_answer(p_attempt uuid,p_question uuid,p_marks integer) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; maximum integer; actor uuid;
begin
 actor:=private.require_academic_educator();
 select x.* into t from public.assessment_attempts x join public.assessments a on a.id=x.assessment_id where x.id=p_attempt and x.submitted_at is not null and a.results_released_at is null and private.assessment_teacher(a.batch_id) for update of a,x;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select q.marks into maximum from public.assessment_questions q join private.assessment_keys k on k.question_id=q.id where q.id=p_question and q.assessment_id=t.assessment_id and k.correct_index is null;
 if not found or p_marks is null or p_marks not between 0 and maximum then raise exception 'Invalid grade'; end if;
 update public.assessment_answers set marks=p_marks where attempt_id=t.id and question_id=p_question;
 if not found then return false; end if;
 update public.assessment_attempts set score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assessment_grade',t.id);return true;
end $$;

commit;

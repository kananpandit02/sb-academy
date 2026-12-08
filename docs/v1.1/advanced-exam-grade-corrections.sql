-- Candidate after results; corrections allowed before release only.
begin;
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
commit;

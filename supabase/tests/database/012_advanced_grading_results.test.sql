begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users(id,email,email_confirmed_at) values
('c1000000-0000-4000-8000-000000000001','graded-educator@example.invalid',now()),
('c1000000-0000-4000-8000-000000000002','graded-student@example.invalid',now()),
('c1000000-0000-4000-8000-000000000003','graded-other-educator@example.invalid',now()),
('c1000000-0000-4000-8000-000000000004','graded-other-student@example.invalid',now());
update public.profiles set status='active',role=case when id in
 ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000003')
 then 'educator'::public.account_role else 'student'::public.account_role end
where id::text like 'c1000000-%';
insert into auth.sessions(id,user_id,created_at,updated_at,not_after)
select ('c1000000-0000-4000-8000-00000000001'||i)::uuid,
 ('c1000000-0000-4000-8000-00000000000'||i)::uuid,now(),now(),now()+interval '1 hour'
from generate_series(1,4) i;
insert into private.registered_devices(id,user_id,credential_digest,display_label)
select ('c1000000-0000-4000-8000-00000000002'||i)::uuid,
 ('c1000000-0000-4000-8000-00000000000'||i)::uuid,repeat(i::text,64),'Disposable test browser'
from generate_series(1,4) i;
insert into private.device_sessions(session_id,user_id,device_id)
select ('c1000000-0000-4000-8000-00000000001'||i)::uuid,
 ('c1000000-0000-4000-8000-00000000000'||i)::uuid,
 ('c1000000-0000-4000-8000-00000000002'||i)::uuid from generate_series(1,4) i;

insert into public.courses(id,title,academic_level,teaching_locale,status) values
('c1000000-0000-4000-8000-000000000031','Grading mathematics','UG','en','published');
insert into public.course_educators(course_id,educator_id) values
('c1000000-0000-4000-8000-000000000031','c1000000-0000-4000-8000-000000000001');
insert into public.batches(id,course_id,title) values
('c1000000-0000-4000-8000-000000000032','c1000000-0000-4000-8000-000000000031','Grading batch');
insert into public.enrollments(batch_id,student_id,status) values
('c1000000-0000-4000-8000-000000000032','c1000000-0000-4000-8000-000000000002','approved'),
('c1000000-0000-4000-8000-000000000032','c1000000-0000-4000-8000-000000000004','approved');
insert into public.test_series(id,batch_id,title) values
('c1000000-0000-4000-8000-000000000033','c1000000-0000-4000-8000-000000000032','Grading series');
-- Seed explicit ranking consent/eligibility and editorial taxonomy only for disposable records.
insert into private.advanced_rank_eligibility(student_id,approved,reviewed_by) values
('c1000000-0000-4000-8000-000000000002',true,'c1000000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000011"}';
do $$
declare collection uuid; exam uuid;
begin
 collection:=public.create_advanced_question_set('Grading question bank',
 '[{"version":1,"kind":"written","prompt":"Explain the proof.","marks":5,"negativeMarks":0}]');
 exam:=public.create_advanced_exam_draft('c1000000-0000-4000-8000-000000000032',
 'c1000000-0000-4000-8000-000000000033',collection,1,'Written exam',now()+interval '1 hour',now()+interval '3 hours',30);
 if public.manage_advanced_exam_draft(exam,1,'publish') <> 'updated' then raise exception 'Could not publish fixture examination';end if;
 perform set_config('sb_test.exam_id',exam::text,true);
end $$;
select is(jsonb_array_length(public.advanced_exam_subject_options(current_setting('sb_test.exam_id')::uuid)->'choices'),
 8,'assigned educator can load the academy taxonomy');
select is(public.set_advanced_exam_subject(current_setting('sb_test.exam_id')::uuid,null,'unconfigured'),
 'invalid','subject must be in the configured taxonomy');
select is(public.set_advanced_exam_subject(current_setting('sb_test.exam_id')::uuid,null,'mathematics'),
 'updated','assigned educator maps the exam subject');
select is(public.set_advanced_exam_subject(current_setting('sb_test.exam_id')::uuid,null,'algebra'),
 'conflict','stale subject edits do not overwrite the mapping');
reset role;
update private.advanced_exams set opens_at=now()-interval '1 hour',closes_at=now()+interval '1 hour'
where id=current_setting('sb_test.exam_id')::uuid;
do $$
begin
 perform set_config('sb_test.question_id',(select id::text from private.advanced_exam_questions
 where exam_id=current_setting('sb_test.exam_id')::uuid),true);
end $$;

set local role authenticated;
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"c1000000-0000-4000-8000-000000000012"}';
do $$
begin
 perform set_config('sb_test.attempt_id',public.start_advanced_exam(current_setting('sb_test.exam_id')::uuid)::text,true);
end $$;
select is(public.submit_advanced_exam(current_setting('sb_test.attempt_id')::uuid,1,
 jsonb_build_object(current_setting('sb_test.question_id'),'A proof uses the definition.'))->>'status',
 'submitted','written answer is submitted');
select is(public.my_advanced_scorecard(current_setting('sb_test.attempt_id')::uuid),null::jsonb,'scorecard is private before release');
reset role;
update private.advanced_exams set closes_at=now()-interval '1 minute' where id=current_setting('sb_test.exam_id')::uuid;

set local role authenticated;
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000013"}';
select throws_ok($$select public.set_advanced_exam_subject(current_setting('sb_test.exam_id')::uuid,'mathematics','algebra')$$,
 '42501','Not authorized','unassigned educator cannot edit the subject mapping');
select throws_ok($$select public.advanced_grading_detail(current_setting('sb_test.attempt_id')::uuid)$$,
 '42501','Not authorized','unassigned educator cannot access written answers');
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000011"}';
select is((select pending from public.advanced_grading_queue(current_setting('sb_test.exam_id')::uuid)),1::bigint,'grading queue shows pending written answer');
select is(public.release_advanced_exam_results(current_setting('sb_test.exam_id')::uuid,true),
 'incomplete','incomplete grades cannot be released');
select is(public.save_advanced_grade_draft(current_setting('sb_test.attempt_id')::uuid,1,
 current_setting('sb_test.question_id')::uuid,3,'State the hypothesis.')->>'status','saved','assigned educator saves draft grade');
select is(public.commit_advanced_grades(current_setting('sb_test.attempt_id')::uuid,2,true)->>'status',
 'committed','educator finalizes grade after close');
select is(public.correct_advanced_grade(current_setting('sb_test.attempt_id')::uuid,current_setting('sb_test.question_id')::uuid,
 3,4,'Corrected partial credit.','Reviewed the original proof.',true),'corrected','educator corrects grade before release');
select is(public.advanced_exam_statistics(current_setting('sb_test.exam_id')::uuid)->>'average',
 '4.00','educator statistics use the corrected score');
select is(public.release_advanced_exam_results(current_setting('sb_test.exam_id')::uuid,true),'released','educator publishes result');
select is(public.set_advanced_exam_subject(current_setting('sb_test.exam_id')::uuid,'mathematics','algebra'),
 'locked','subject mapping is immutable after results release');
select is(public.correct_advanced_grade(current_setting('sb_test.attempt_id')::uuid,current_setting('sb_test.question_id')::uuid,
 4,5,'After release','Reviewed the original proof.',true),'locked','released grades are immutable');
reset role;
select is((select count(*) from private.advanced_exam_grade_audit where attempt_id=current_setting('sb_test.attempt_id')::uuid
 and action='correction' and changes->>'reason'='Reviewed the original proof.'),1::bigint,'grade correction reason is recorded');

set local role authenticated;
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"c1000000-0000-4000-8000-000000000014"}';
select is(public.my_advanced_scorecard(current_setting('sb_test.attempt_id')::uuid),null::jsonb,'another enrolled student cannot see the scorecard');
select is(public.my_advanced_scope_rank(current_setting('sb_test.exam_id')::uuid,'exam'),null::jsonb,'nonparticipant cannot query rank');
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"c1000000-0000-4000-8000-000000000012"}';
select is((select score from public.my_advanced_results()),4::numeric,'student sees own corrected released score');
select is(public.my_advanced_scorecard(current_setting('sb_test.attempt_id')::uuid)#>>'{questions,0,feedback}',
 'Corrected partial credit.','released scorecard includes the corrected feedback');
select is(public.my_advanced_series_performance('c1000000-0000-4000-8000-000000000033')->>'released','1','series analytics include released exam');
select is((select count(*) from unnest(array['exam','series','batch','academy','week','month']) scope
 where public.my_advanced_scope_rank(current_setting('sb_test.exam_id')::uuid,scope)->>'rank'='1'),6::bigint,
 'all six performance scopes report the student rank');
select is(public.my_advanced_subject_rank(current_setting('sb_test.exam_id')::uuid)->>'rank','1','subject ranking uses the assigned taxonomy');
select is(public.my_advanced_scope_rank(current_setting('sb_test.exam_id')::uuid,'improvement'),null::jsonb,
 'improvement requires more than one released exam');

set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000011"}';
do $$
declare collection uuid; exam uuid;
begin
 collection:=public.create_advanced_question_set('Objective question bank',
 '[{"version":1,"kind":"boolean","prompt":"Is this statement true?","marks":2,"negativeMarks":0,"answerKey":true}]');
 exam:=public.create_advanced_exam_draft('c1000000-0000-4000-8000-000000000032',
  'c1000000-0000-4000-8000-000000000033',collection,1,'Timed objective exam',now()+interval '1 hour',now()+interval '3 hours',30);
 if public.manage_advanced_exam_draft(exam,1,'publish') <> 'updated' then raise exception 'Could not publish fixture examination';end if;
 perform set_config('sb_test.timed_exam_id',exam::text,true);
end $$;
select is(public.finalize_expired_exam_attempts(current_setting('sb_test.timed_exam_id')::uuid),0,
 'educator cannot finalize attempts while the examination window remains open');
reset role;
update private.advanced_exams set opens_at=now()-interval '1 hour',closes_at=now()+interval '1 hour'
where id=current_setting('sb_test.timed_exam_id')::uuid;
do $$
begin
 perform set_config('sb_test.timed_question_id',(select id::text from private.advanced_exam_questions
 where exam_id=current_setting('sb_test.timed_exam_id')::uuid),true);
end $$;
set local role authenticated;
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"c1000000-0000-4000-8000-000000000012"}';
do $$
begin
 perform set_config('sb_test.timed_attempt_id',public.start_advanced_exam(current_setting('sb_test.timed_exam_id')::uuid)::text,true);
end $$;
select is(public.save_advanced_exam_answers(current_setting('sb_test.timed_attempt_id')::uuid,1,
 jsonb_build_object(current_setting('sb_test.timed_question_id'),true))->>'status','saved','answer is saved before expiry');
reset role;
update private.advanced_exams set closes_at=now()-interval '1 minute' where id=current_setting('sb_test.timed_exam_id')::uuid;
update private.advanced_exam_attempts set started_at=now()-interval '31 minutes',deadline=now()-interval '1 minute'
where id=current_setting('sb_test.timed_attempt_id')::uuid;
set local role authenticated;
select is(public.save_advanced_exam_answers(current_setting('sb_test.timed_attempt_id')::uuid,2,
 jsonb_build_object(current_setting('sb_test.timed_question_id'),false))->>'status','expired','late edit cannot replace saved answer');
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000013"}';
select throws_ok($$select public.finalize_expired_exam_attempts(current_setting('sb_test.timed_exam_id')::uuid)$$,
 '42501','Not authorized','unassigned educator cannot finalize another examination');
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"c1000000-0000-4000-8000-000000000011"}';
select is(public.finalize_expired_exam_attempts(current_setting('sb_test.timed_exam_id')::uuid),1,'assigned educator finalizes the abandoned attempt');
select is(public.finalize_expired_exam_attempts(current_setting('sb_test.timed_exam_id')::uuid),0,'finalization is idempotent');
select is(public.release_advanced_exam_results(current_setting('sb_test.timed_exam_id')::uuid,true),
 'released','finalized objective attempt allows result release');
set local request.jwt.claims='{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"c1000000-0000-4000-8000-000000000012"}';
select is((public.my_advanced_scorecard(current_setting('sb_test.timed_attempt_id')::uuid)->>'score')::numeric,2::numeric,
 'the expired attempt is scored using the saved answer');
select is(public.my_advanced_scope_rank(current_setting('sb_test.timed_exam_id')::uuid,'improvement')->>'exams',
 '2','improvement ranking includes both released exams');
select * from finish();
rollback;

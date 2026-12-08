begin;
create extension if not exists pgtap with schema extensions;
select plan(25);
insert into auth.users(id,email,email_confirmed_at) values
('60000000-0000-4000-8000-000000000001','exam-owner@example.invalid',now()),
('60000000-0000-4000-8000-000000000002','exam-other@example.invalid',now()),
('60000000-0000-4000-8000-000000000003','exam-student@example.invalid',now()),
('60000000-0000-4000-8000-000000000004','exam-outsider@example.invalid',now());
insert into auth.sessions(id,user_id,created_at,updated_at) values
('60000000-0000-4000-8000-000000000023','60000000-0000-4000-8000-000000000003',now(),now());
update public.profiles set role='educator',status='active' where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002');
update public.profiles set status='active' where id in ('60000000-0000-4000-8000-000000000003','60000000-0000-4000-8000-000000000004');
insert into public.courses(id,title,academic_level,teaching_locale,status) values ('60000000-0000-4000-8000-000000000011','Exam mathematics','UG','en','published');
insert into public.course_educators values ('60000000-0000-4000-8000-000000000011','60000000-0000-4000-8000-000000000001');
insert into public.batches(id,course_id,title,capacity) values ('60000000-0000-4000-8000-000000000012','60000000-0000-4000-8000-000000000011','Exam batch',10);
insert into public.enrollments(batch_id,student_id,status) values ('60000000-0000-4000-8000-000000000012','60000000-0000-4000-8000-000000000003','approved');
select ok(not has_table_privilege('authenticated','private.assessment_keys','SELECT'),'answer keys inaccessible');
select ok(not has_column_privilege('authenticated','public.assessment_attempts','score','SELECT'),'direct score access denied');
select ok(not has_column_privilege('authenticated','public.assessment_answers','marks','SELECT'),'direct answer marks denied');
select ok(not has_function_privilege('anon','public.start_assessment(uuid)','EXECUTE'),'anonymous cannot start');
set local role authenticated;
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select throws_ok($q$select public.create_assignment('60000000-0000-4000-8000-000000000012','Homework','Solve',now()+interval '1 hour',10)$q$,'42501','Not authorized','educator MFA required');
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.create_test_series('60000000-0000-4000-8000-000000000012','Series')$q$,'42501','Not authorized','unassigned educator denied');
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select lives_ok($q$select public.create_assignment('60000000-0000-4000-8000-000000000012','Homework','Solve',now()+interval '1 hour',10)$q$,'create assignment');
select lives_ok($q$select public.create_assessment('60000000-0000-4000-8000-000000000012',null,'Exam',30,now()-interval '1 minute',now()+interval '1 hour','[{"prompt":"2+2","options":["4","3","2","1"],"correct":0,"marks":2}]')$q$,'create exam');
select lives_ok($q$select public.save_question_bank('Bank','[{"prompt":"2+2","options":["4","3","2","1"],"correct":0,"marks":2}]')$q$,'save question bank');
select is((select count(*) from public.list_question_bank()),1::bigint,'owner can reuse bank');
select ok(public.publish_assessment((select id from public.assessments where title='Exam')),'publish exam');
select ok(not public.release_assessment_results((select id from public.assessments where title='Exam')),'early result release denied');
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.assignments),0::bigint,'outsider sees no assignments');
select is((select count(*) from public.assessments),0::bigint,'outsider sees no exams');
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.assessment_questions),0::bigint,'questions hidden before start');
select ok(public.submit_assignment((select id from public.assignments),'Solution'),'student submission');
select ok(not public.submit_assignment((select id from public.assignments),'Duplicate'),'duplicate denied');
select throws_ok($q$select public.start_assessment((select id from public.assessments))$q$,'42501','Session unavailable','student without an admitted session cannot start');
reset role;
set local role service_role;
select is(public.sb_admit_device(
  '60000000-0000-4000-8000-000000000003','60000000-0000-4000-8000-000000000023',repeat('a',64),'CI browser'
),'admitted','trusted backend admits the student session');
reset role;
set local role authenticated;
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"60000000-0000-4000-8000-000000000023"}';
select lives_ok($q$select public.start_assessment((select id from public.assessments))$q$,'student starts exam');
select ok(public.save_assessment_answers((select id from public.assessment_attempts),jsonb_build_object((select id::text from public.assessment_questions),'0')),'autosave answer');
select ok(public.submit_assessment((select id from public.assessment_attempts),jsonb_build_object((select id::text from public.assessment_questions),'0')),'submit exam');
select is((select count(*) from public.visible_assessment_scores()),0::bigint,'unreleased result invisible');
reset role;
update public.assessments set opens_at=now()-interval '2 hours',closes_at=now()-interval '1 minute' where title='Exam';
set local role authenticated;
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select ok(public.release_assessment_results((select id from public.assessments where title='Exam')),'release graded results');
set local request.jwt.claims='{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}';
select is((select score from public.student_performance()),2,'correct score after release');
reset role;
select * from finish();
rollback;

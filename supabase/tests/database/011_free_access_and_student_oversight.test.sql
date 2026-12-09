begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users(id,email,email_confirmed_at) values
('b1000000-0000-4000-8000-000000000001','operator@example.invalid',now()),
('b1000000-0000-4000-8000-000000000002','free-student@example.invalid',now()),
('b1000000-0000-4000-8000-000000000003','other-student@example.invalid',now());
update public.profiles set role='developer' where id='b1000000-0000-4000-8000-000000000001';
update public.profiles set status='active' where id::text like 'b1000000-%';
insert into public.account_role_memberships(user_id,role) values
('b1000000-0000-4000-8000-000000000001','admin'),('b1000000-0000-4000-8000-000000000001','super_admin');
insert into auth.sessions(id,user_id,created_at,updated_at,not_after) values
('b1000000-0000-4000-8000-000000000011','b1000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour'),
('b1000000-0000-4000-8000-000000000012','b1000000-0000-4000-8000-000000000002',now(),now(),now()+interval '1 hour'),
('b1000000-0000-4000-8000-000000000013','b1000000-0000-4000-8000-000000000003',now(),now(),now()+interval '1 hour');
insert into private.registered_devices(id,user_id,credential_digest,display_label) values
('b1000000-0000-4000-8000-000000000021','b1000000-0000-4000-8000-000000000001',repeat('a',64),'Operator device'),
('b1000000-0000-4000-8000-000000000022','b1000000-0000-4000-8000-000000000002',repeat('b',64),'Student device'),
('b1000000-0000-4000-8000-000000000023','b1000000-0000-4000-8000-000000000003',repeat('c',64),'Other student device');
insert into private.device_sessions(session_id,user_id,device_id) values
('b1000000-0000-4000-8000-000000000011','b1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000021'),
('b1000000-0000-4000-8000-000000000012','b1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000022'),
('b1000000-0000-4000-8000-000000000013','b1000000-0000-4000-8000-000000000003','b1000000-0000-4000-8000-000000000023');
insert into public.courses(id,title,academic_level,teaching_locale,status) values
('b1000000-0000-4000-8000-000000000031','Free mathematics','UG','en','published');
insert into public.batches(id,course_id,title,capacity) values
('b1000000-0000-4000-8000-000000000032','b1000000-0000-4000-8000-000000000031','One seat',1);
insert into public.test_series(id,batch_id,title,lifecycle,access_model) values
('b1000000-0000-4000-8000-000000000033','b1000000-0000-4000-8000-000000000032','Free mathematics tests','published','free'),
('b1000000-0000-4000-8000-000000000034','b1000000-0000-4000-8000-000000000032','Paid mathematics tests','published','premium');
insert into public.assessments(batch_id,series_id,title,duration_minutes,opens_at,closes_at,published,created_by) values
('b1000000-0000-4000-8000-000000000032','b1000000-0000-4000-8000-000000000033','Practice test',30,now(),now()+interval '2 hours',true,'b1000000-0000-4000-8000-000000000001');

select ok(not has_function_privilege('anon','public.lookup_student_account(text)','execute'),'anonymous oversight denied');
set local role authenticated;
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000012"}';
select throws_ok($$select public.lookup_student_account('other-student@example.invalid')$$,'42501','Not authorized','student cannot look up accounts');
select is(public.enroll_free_course('b1000000-0000-4000-8000-000000000031'),'enrolled','verified student joins free course directly');
select is((select count(*) from public.independent_free_series_catalog()),1::bigint,'only eligible free series is listed');
select is(public.enroll_independent_free_series('b1000000-0000-4000-8000-000000000033'),'enrolled','verified student joins free series directly');
select is(public.enroll_independent_free_series('b1000000-0000-4000-8000-000000000033'),'enrolled','repeat enrollment remains successful at capacity');
select is(public.enroll_independent_free_series('b1000000-0000-4000-8000-000000000034'),'unavailable','paid series unavailable through free enrollment');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000013"}';
select is(public.enroll_independent_free_series('b1000000-0000-4000-8000-000000000033'),'full','series seat limit enforced');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"b1000000-0000-4000-8000-000000000011"}';
select throws_ok($$select public.lookup_student_account('free-student@example.invalid')$$,'42501','Not authorized','developer workspace cannot oversee students');
set local request.headers='{"x-sb-workspace":"admin"}';
select throws_ok($$select public.review_student_ranking_eligibility('b1000000-0000-4000-8000-000000000002',false,true)$$,
 '42501','Not authorized','Admin cannot review private ranking eligibility');
select is((select status::text from public.lookup_student_account('FREE-student@example.invalid')),'active','selected Admin finds verified student');
select is(public.change_student_account_status('b1000000-0000-4000-8000-000000000002','active','suspended'),'updated','Admin suspends student access');
select is(public.change_student_account_status('b1000000-0000-4000-8000-000000000002','active','suspended'),'conflict','stale status cannot overwrite a change');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000012"}';
set local request.headers='{}';
select throws_ok($$select public.independent_free_series_catalog()$$,'42501','Session unavailable','suspended student cannot access series');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"b1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"super_admin"}';
select is(public.change_student_account_status('b1000000-0000-4000-8000-000000000002','suspended','active'),'updated','Super Admin restores student access');
select is(public.student_ranking_eligibility('b1000000-0000-4000-8000-000000000002'),false,'ranking eligibility defaults to excluded');
select is(public.review_student_ranking_eligibility('b1000000-0000-4000-8000-000000000002',false,true),
 'updated','Super Admin reviews ranking eligibility independently of free participation');
select is(public.review_student_ranking_eligibility('b1000000-0000-4000-8000-000000000002',false,false),
 'conflict','stale eligibility review does not discard the newer decision');
reset role;
select ok(exists(select 1 from public.enrollments where student_id='b1000000-0000-4000-8000-000000000002' and status='approved')
 and exists(select 1 from public.test_series_enrollments where student_id='b1000000-0000-4000-8000-000000000002'),'course and series records survive suspension and restoration');
select is((select count(*) from private.approval_audit where target_id='b1000000-0000-4000-8000-000000000002'),2::bigint,'both transitions are audited exactly once');
select is((select count(*) from private.advanced_rank_eligibility_audit where student_id='b1000000-0000-4000-8000-000000000002'
 and not was_eligible and is_eligible),1::bigint,'ranking eligibility change is audited');
select * from finish();
rollback;

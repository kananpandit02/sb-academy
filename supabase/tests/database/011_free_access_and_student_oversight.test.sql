begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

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

insert into public.account_role_memberships(user_id,role) values('b1000000-0000-4000-8000-000000000001','educator');
insert into public.course_educators(course_id,educator_id) values
('b1000000-0000-4000-8000-000000000031','b1000000-0000-4000-8000-000000000001');
select ok(not has_function_privilege('authenticated','public.grade_assignment(uuid,uuid,integer,text)','execute'),'legacy grade publishing cannot bypass review');
select ok(not has_function_privilege('authenticated','private.publish_assignment_grades(uuid,uuid[],integer[])','execute'),'internal assignment publication cannot be called directly');
set local role authenticated;
set local request.headers='{"x-sb-workspace":"educator"}';
do $$
begin
 perform set_config('sb_test.assignment',public.create_assignment_draft('b1000000-0000-4000-8000-000000000032',
 'Text assignment','Explain the calculation.',now()+interval '1 hour',10)::text,true);
end $$;
select is((select lifecycle from public.assignments where id=current_setting('sb_test.assignment')::uuid),'draft',
 'assigned educator can read the draft');
set local request.headers='{"x-sb-workspace":"admin"}';
select throws_ok($$select public.manage_assignment(current_setting('sb_test.assignment')::uuid,0,'publish')$$,
 '42501','Not authorized','Admin cannot publish on behalf of the educator');
set local request.headers='{"x-sb-workspace":"educator"}';
select is(public.manage_assignment(current_setting('sb_test.assignment')::uuid,0,'publish'),'updated','assigned educator publishes the draft');
set local request.headers='{}';
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000013"}';
select throws_ok($$select public.submit_assignment(current_setting('sb_test.assignment')::uuid,'Not enrolled')$$,
 '42501','Not authorized','student outside the batch cannot submit');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000012"}';
select ok(public.submit_assignment(current_setting('sb_test.assignment')::uuid,'The answer is justified.'),'enrolled student submits a text answer');
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"b1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"educator"}';
select is(public.save_assignment_grade_draft(current_setting('sb_test.assignment')::uuid,
 'b1000000-0000-4000-8000-000000000002',9,'Clear reasoning.',0),'updated','educator saves a private draft grade');
select throws_ok($$select public.publish_assignment_grades(current_setting('sb_test.assignment')::uuid,
 array['b1000000-0000-4000-8000-000000000002'::uuid],array[1])$$,
 '22023','Publication unavailable','publication is denied before the deadline');
set local request.headers='{}';
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000012"}';
select is((select marks from public.assignment_submissions where assignment_id=current_setting('sb_test.assignment')::uuid),
 null::integer,'student does not see the draft grade');
reset role;
update public.assignments set due_at=now()-interval '1 minute' where id=current_setting('sb_test.assignment')::uuid;
set local role authenticated;
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"b1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"educator"}';
select is(public.publish_assignment_grades(current_setting('sb_test.assignment')::uuid,
 array['b1000000-0000-4000-8000-000000000002'::uuid],array[1]),1,'educator publishes the reviewed revision');
set local request.headers='{}';
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"b1000000-0000-4000-8000-000000000012"}';
select is((select marks from public.assignment_submissions where assignment_id=current_setting('sb_test.assignment')::uuid),
 9,'student sees the released grade');
select is((select count(*) from public.assignment_result_notifications where assignment_id=current_setting('sb_test.assignment')::uuid),
 1::bigint,'result publication produces one private notification');
select ok(public.read_assignment_result_notification((select id from public.assignment_result_notifications
 where assignment_id=current_setting('sb_test.assignment')::uuid)),'recipient acknowledges the notification');

reset role;
update public.batches set capacity=2 where id='b1000000-0000-4000-8000-000000000032';
insert into public.enrollments(batch_id,student_id,status) values
('b1000000-0000-4000-8000-000000000032','b1000000-0000-4000-8000-000000000003','approved');
set local role authenticated;
set local request.jwt.claims='{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"b1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"admin"}';
select throws_ok($$select public.educator_batch_students('b1000000-0000-4000-8000-000000000032')$$,
 '42501','Not authorized','Admin workspace cannot read the educator roster');
set local request.headers='{"x-sb-workspace":"educator"}';
select is((select occupied from public.educator_batch_summary('b1000000-0000-4000-8000-000000000032')),
 2::bigint,'assigned educator sees occupied capacity');
select is((select count(*) from public.educator_batch_students('b1000000-0000-4000-8000-000000000032')),
 2::bigint,'assigned educator sees enrolled students');
select is(public.update_educator_batch('b1000000-0000-4000-8000-000000000032','Free mathematics batch',1,'One seat',2),
 'capacity_below_enrollment','batch cannot evict existing enrollments by lowering capacity');
select is(public.update_educator_batch('b1000000-0000-4000-8000-000000000032','Free mathematics batch',3,'One seat',2),
 'updated','assigned educator can add capacity');
select is(public.update_educator_batch('b1000000-0000-4000-8000-000000000032','Stale name',4,'One seat',2),
 'conflict','stale batch edit is rejected');
select throws_ok($$select public.academy_activity_report()$$,'42501','Not authorized','educator cannot read academy-wide reports');
set local request.headers='{"x-sb-workspace":"admin"}';
select ok(public.academy_activity_report()->>'enrollments'='2' and not (public.academy_activity_report()?'administrators'),
 'Admin sees activity totals without Super Admin fields');
set local request.headers='{"x-sb-workspace":"super_admin"}';
select is(public.academy_activity_report()->>'administrators','1','Super Admin sees distinct privileged account totals');
select * from finish();
rollback;

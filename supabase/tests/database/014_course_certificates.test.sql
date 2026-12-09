begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users(id,email,email_confirmed_at)
select ('e1000000-0000-4000-8000-00000000000'||i)::uuid,'certificate-'||i||'@example.invalid',now()
from generate_series(1,4) i;
update public.profiles set status='active',display_name='Verified academy participant'
where id::text like 'e1000000-%';
update public.profiles set role='educator',display_name='Academy educator' where id='e1000000-0000-4000-8000-000000000001';
update public.profiles set role='super_admin',display_name='Academy Super Admin' where id='e1000000-0000-4000-8000-000000000004';
insert into auth.sessions(id,user_id,created_at,updated_at,not_after)
select ('e1000000-0000-4000-8000-00000000001'||i)::uuid,
 ('e1000000-0000-4000-8000-00000000000'||i)::uuid,now(),now(),now()+interval '1 hour' from generate_series(1,4) i;
insert into private.registered_devices(id,user_id,credential_digest,display_label)
select ('e1000000-0000-4000-8000-00000000002'||i)::uuid,
 ('e1000000-0000-4000-8000-00000000000'||i)::uuid,repeat(i::text,64),'Disposable certificate device' from generate_series(1,4) i;
insert into private.device_sessions(session_id,user_id,device_id)
select ('e1000000-0000-4000-8000-00000000001'||i)::uuid,
 ('e1000000-0000-4000-8000-00000000000'||i)::uuid,
 ('e1000000-0000-4000-8000-00000000002'||i)::uuid from generate_series(1,4) i;
insert into public.courses(id,title,academic_level,teaching_locale) values
('e1000000-0000-4000-8000-000000000031','Proof and reasoning','UG','en');
insert into public.course_educators values ('e1000000-0000-4000-8000-000000000031','e1000000-0000-4000-8000-000000000001');
insert into public.batches(id,course_id,title) values
('e1000000-0000-4000-8000-000000000032','e1000000-0000-4000-8000-000000000031','Proof batch');

select ok(not has_table_privilege('anon','public.learning_certificates','select'),'certificate records are private');
set local role authenticated;
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"e1000000-0000-4000-8000-000000000011"}';
select is(public.save_course_certificate_criteria('e1000000-0000-4000-8000-000000000031',array['Proof exercise']),
 'updated','educator configures draft course with default 75 and 60 thresholds');
select lives_ok($$select public.publish_educator_course('e1000000-0000-4000-8000-000000000031')$$,'course publishes with its saved criteria');
select is(public.save_course_certificate_criteria('e1000000-0000-4000-8000-000000000031',array['Changed'],50,50,1),
 'locked','published certificate criteria cannot be rewritten');
reset role;
insert into public.enrollments(batch_id,student_id,status,created_at) values
('e1000000-0000-4000-8000-000000000032','e1000000-0000-4000-8000-000000000002','approved',now()-interval '3 hours'),
('e1000000-0000-4000-8000-000000000032','e1000000-0000-4000-8000-000000000003','approved',now()-interval '3 hours');
insert into public.live_classes(id,batch_id,title,starts_at,ends_at,meet_url,actual_started_at,actual_ended_at) values
('e1000000-0000-4000-8000-000000000033','e1000000-0000-4000-8000-000000000032','Proof session',now()-interval '2 hours',
 now()-interval '1 hour','https://meet.google.com/abc-defg-hij',now()-interval '2 hours',now()-interval '1 hour');
insert into public.assessments(id,batch_id,title,duration_minutes,opens_at,closes_at,published,created_by) values
('e1000000-0000-4000-8000-000000000034','e1000000-0000-4000-8000-000000000032','Final proof test',30,now()-interval '30 minutes',
 now()+interval '1 hour',true,'e1000000-0000-4000-8000-000000000001');
insert into public.assessment_questions(id,assessment_id,position,prompt,options,marks) values
('e1000000-0000-4000-8000-000000000035','e1000000-0000-4000-8000-000000000034',1,'Choose the proof.',
 '["Direct proof","Unsupported conclusion"]',10);
insert into private.assessment_keys(question_id,correct_index) values('e1000000-0000-4000-8000-000000000035',0);
insert into public.assignments(id,batch_id,title,instructions,due_at,max_marks,created_by) values
('e1000000-0000-4000-8000-000000000036','e1000000-0000-4000-8000-000000000032',
 'Written proof','Explain the key step.',now()+interval '1 hour',10,'e1000000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"e1000000-0000-4000-8000-000000000012"}';
select is((public.my_published_certificate_criteria()->0->>'attendance_percent')::integer,75,'enrolled student sees published attendance threshold');
select is(public.sync_my_course_certificates(),0,'certificate is unavailable before official results');
do $$
declare attempt uuid;
begin
 attempt:=public.start_assessment('e1000000-0000-4000-8000-000000000034');
 if not public.submit_assessment(attempt,'{"e1000000-0000-4000-8000-000000000035":"0"}') then raise exception 'Could not submit final exam';end if;
 if not public.submit_assignment('e1000000-0000-4000-8000-000000000036','A verified submission.') then raise exception 'Could not submit assignment';end if;
end $$;
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"e1000000-0000-4000-8000-000000000013"}';
do $$
declare attempt uuid;
begin
 attempt:=public.start_assessment('e1000000-0000-4000-8000-000000000034');
 if not public.submit_assessment(attempt,'{"e1000000-0000-4000-8000-000000000035":"1"}') then raise exception 'Could not submit final exam';end if;
 if not public.submit_assignment('e1000000-0000-4000-8000-000000000036','Another verified submission.') then raise exception 'Could not submit assignment';end if;
end $$;
reset role;
update public.assignments set due_at=now()-interval '1 minute' where id='e1000000-0000-4000-8000-000000000036';
update public.assessments set closes_at=now()-interval '1 minute' where id='e1000000-0000-4000-8000-000000000034';
set local role authenticated;
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"e1000000-0000-4000-8000-000000000011"}';
select is(public.publish_course_certificate_results('e1000000-0000-4000-8000-000000000032',
 array['e1000000-0000-4000-8000-000000000036'::uuid],array['e1000000-0000-4000-8000-000000000033'::uuid],
 'e1000000-0000-4000-8000-000000000034','standard'),'invalid','unreleased final exam cannot be used for certification');
select ok(public.release_assessment_results('e1000000-0000-4000-8000-000000000034'),'educator officially releases final results');
do $$
declare student uuid;
begin
 foreach student in array array['e1000000-0000-4000-8000-000000000002'::uuid,'e1000000-0000-4000-8000-000000000003'::uuid] loop
  perform public.record_course_activity_completion('e1000000-0000-4000-8000-000000000032',student,1);
  perform public.mark_class_attendance('e1000000-0000-4000-8000-000000000033',student,'present');
  perform public.save_assignment_grade_draft('e1000000-0000-4000-8000-000000000036',student,9,'Evaluated',0);
 end loop;
 perform public.publish_assignment_grades('e1000000-0000-4000-8000-000000000036',
  array['e1000000-0000-4000-8000-000000000003'::uuid],array[1]);
end $$;
select is(public.publish_course_certificate_results('e1000000-0000-4000-8000-000000000032',
 array['e1000000-0000-4000-8000-000000000036'::uuid],array['e1000000-0000-4000-8000-000000000033'::uuid],
 'e1000000-0000-4000-8000-000000000034','standard'),'published','educator publishes the official course completion results');
reset role;
select is((select count(*) from public.learning_certificates where course_id='e1000000-0000-4000-8000-000000000031'),
 0::bigint,'a private draft grade and a failed final exam never qualify');
set local role authenticated;
select is(public.publish_assignment_grades('e1000000-0000-4000-8000-000000000036',
 array['e1000000-0000-4000-8000-000000000002'::uuid],array[1]),1,'remaining mandatory assignment grade is published');
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"e1000000-0000-4000-8000-000000000012"}';
select is((select count(*) from public.learning_certificates),1::bigint,'qualifying student automatically receives a certificate');
select is((select issuer_name from public.learning_certificates),'Academy educator','authorized issuer is snapshotted');
select is(public.sync_my_course_certificates(),0,'a repeated qualification check cannot issue a duplicate');
do $$
begin
 perform set_config('sb_test.certificate',(select id::text from public.learning_certificates),true);
end $$;
select throws_ok($$select public.manage_course_certificate(current_setting('sb_test.certificate')::uuid,'revoke','Student cannot do this')$$,
 '42501','Not authorized','student cannot administer certificates');
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"e1000000-0000-4000-8000-000000000013"}';
select is((select count(*) from public.learning_certificates),0::bigint,'other enrolled student cannot see a peer certificate');
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal2","session_id":"e1000000-0000-4000-8000-000000000014"}';
select is(public.manage_course_certificate(current_setting('sb_test.certificate')::uuid,'revoke',''), 'invalid','certificate revocation requires a reason');
select is(public.manage_course_certificate(current_setting('sb_test.certificate')::uuid,'revoke','Correction requested by examination office'),
 'revoked','Super Admin can revoke with a reason');
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"e1000000-0000-4000-8000-000000000012"}';
select is(public.sync_my_course_certificates(),0,'revocation cannot be bypassed through automatic issuance');
set local request.jwt.claims='{"sub":"e1000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal2","session_id":"e1000000-0000-4000-8000-000000000014"}';
select is(public.manage_course_certificate(current_setting('sb_test.certificate')::uuid,'reissue','Verified the corrected certificate record'),
 'reissued','Super Admin reissues with a fresh identity and audit reason');
reset role;
select is((select count(*) from private.course_certificate_audit),3::bigint,'issuance, revocation and reissue are audited');
select is((select count(*) from public.learning_certificates where course_id='e1000000-0000-4000-8000-000000000031' and revoked_at is null),
 1::bigint,'one active certificate remains after reissue');
select * from finish();
rollback;

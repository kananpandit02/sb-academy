begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users(id,email,email_confirmed_at) values
('a1000000-0000-4000-8000-000000000001','workspace-owner@example.invalid',now()),
('a1000000-0000-4000-8000-000000000002','workspace-other@example.invalid',now());
update public.profiles set role='developer',status='active' where id='a1000000-0000-4000-8000-000000000001';
update public.profiles set status='active' where id='a1000000-0000-4000-8000-000000000002';
insert into public.account_role_memberships (user_id,role)
select 'a1000000-0000-4000-8000-000000000001', role
from unnest(enum_range(null::public.account_role)) as r(role);
insert into auth.sessions(id,user_id,created_at,updated_at,not_after) values
('a1000000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour'),
('a1000000-0000-4000-8000-000000000012','a1000000-0000-4000-8000-000000000002',now(),now(),now()+interval '1 hour'),
('a1000000-0000-4000-8000-000000000013','a1000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour');

select ok(not has_function_privilege('anon','public.selected_account_workspace()','EXECUTE'),'anonymous selection is denied');
select ok(not has_table_privilege('authenticated','public.account_role_memberships','INSERT'),'client cannot grant roles');
set local role authenticated;
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"super_admin"}';
select is(public.selected_account_workspace()::text,'super_admin','super admin workspace resolves');
set local request.headers='{"x-sb-workspace":"developer"}';
select is(public.selected_account_workspace()::text,'developer','developer workspace resolves');
set local request.headers='{"x-sb-workspace":"admin"}';
select is(public.selected_account_workspace()::text,'admin','admin workspace resolves');
set local request.headers='{"x-sb-workspace":"educator"}';
select is(public.selected_account_workspace()::text,'educator','educator workspace resolves');
select lives_ok($sql$select public.create_educator_course('Workspace test course','Description','UG','en')$sql$,'educator workspace can create a course');
set local request.headers='{"x-sb-workspace":"student"}';
select is(public.selected_account_workspace()::text,'student','student workspace resolves');
select throws_ok($sql$select public.create_educator_course('Unauthorized course','Description','UG','en')$sql$,'42501','Not authorized','student workspace cannot act as educator');
select is((select role::text from public.profiles where id=auth.uid()),'developer','workspace selection preserves the primary profile role');
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"a1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"admin"}';
select is(public.selected_account_workspace()::text,null,'password-only session cannot select admin');
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000012"}';
select is(public.selected_account_workspace()::text,null,'session must belong to the requesting user');
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000012"}';
select is(public.selected_account_workspace()::text,null,'role must belong to the requesting user');
select is((select count(*) from public.account_role_memberships where user_id='a1000000-0000-4000-8000-000000000001'),0::bigint,'other user cannot read memberships');
reset role;
delete from public.account_role_memberships where user_id='a1000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000011"}';
select is(public.selected_account_workspace()::text,null,'revoked membership stops authorizing immediately');


reset role;
insert into public.batches(id,course_id,title)
select 'a1000000-0000-4000-8000-000000000021',id,'Workspace exam batch'
from public.courses where title='Workspace test course';
insert into public.enrollments(batch_id,student_id,status) values
('a1000000-0000-4000-8000-000000000021','a1000000-0000-4000-8000-000000000001','approved');
insert into private.advanced_question_sets(id,educator_id,title) values
('a1000000-0000-4000-8000-000000000022','a1000000-0000-4000-8000-000000000001','Workspace exam questions');
insert into private.advanced_questions(id,set_id,position,kind,prompt,marks) values
('a1000000-0000-4000-8000-000000000025','a1000000-0000-4000-8000-000000000022',1,
 'boolean','Two plus two equals four.',2);
insert into private.advanced_question_keys(question_id,answer_key) values
('a1000000-0000-4000-8000-000000000025','true');
insert into private.registered_devices(id,user_id,credential_digest,display_label) values
('a1000000-0000-4000-8000-000000000024','a1000000-0000-4000-8000-000000000001',repeat('a',64),'Disposable test device');
insert into private.device_sessions(session_id,user_id,device_id) values
('a1000000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000024');

set local role authenticated;
set local request.headers='{"x-sb-workspace":"educator"}';
do $$
begin
 perform set_config('sb_test.exam_id',public.create_advanced_exam_draft(
  'a1000000-0000-4000-8000-000000000021',null,'a1000000-0000-4000-8000-000000000022',
  1,'Workspace examination',now()+interval '1 hour',now()+interval '3 hours',30)::text,true);
end $$;
select is(public.manage_advanced_exam_draft(current_setting('sb_test.exam_id')::uuid,1,'publish'),
 'updated','selected educator publishes the examination');
reset role;
-- Move the published fixture into its sitting window without waiting an hour.
update private.advanced_exams set opens_at=now()-interval '1 hour',closes_at=now()+interval '1 hour'
where id=current_setting('sb_test.exam_id')::uuid;
do $$
begin
 perform set_config('sb_test.question_id',(
  select id::text from private.advanced_exam_questions where exam_id=current_setting('sb_test.exam_id')::uuid
 ),true);
end $$;

set local role authenticated;
set local request.headers='{"x-sb-workspace":"student"}';
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000013"}';
select throws_ok($sql$select public.start_advanced_exam(current_setting('sb_test.exam_id')::uuid)$sql$,
 '42501',null,'selected student workspace cannot start without device admission');
set local request.jwt.claims='{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"a1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"educator"}';
select throws_ok($sql$select public.start_advanced_exam(current_setting('sb_test.exam_id')::uuid)$sql$,
 '42501','Not authorized','admitted educator workspace cannot start a student attempt');
set local request.headers='{"x-sb-workspace":"student"}';
select is((select count(*) from public.student_advanced_exam_catalog()),1::bigint,
 'eligible selected student workspace sees the examination');
select lives_ok($sql$
 select set_config('sb_test.attempt_id',public.start_advanced_exam(current_setting('sb_test.exam_id')::uuid)::text,true)
 $sql$,
 'admitted student workspace can start even though the primary role is developer');
select is(public.save_advanced_exam_answers(current_setting('sb_test.attempt_id')::uuid,1,
 jsonb_build_object(current_setting('sb_test.question_id'),true))->>'status',
 'saved','selected student saves an answer');
select is(public.submit_advanced_exam(current_setting('sb_test.attempt_id')::uuid,2)->>'status',
 'submitted','selected student submits the saved attempt');
select is(public.save_advanced_exam_answers(current_setting('sb_test.attempt_id')::uuid,2,
 jsonb_build_object(current_setting('sb_test.question_id'),false))->>'status',
 'submitted','submitted answers cannot be changed');
reset role;
select is((select score from private.advanced_exam_attempts where id=current_setting('sb_test.attempt_id')::uuid),
 2::numeric,'the immutable answer key produces the expected score');

select * from finish();
rollback;

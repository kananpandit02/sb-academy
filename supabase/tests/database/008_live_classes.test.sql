begin;
create extension if not exists pgtap with schema extensions;
select plan(25);
insert into auth.users(id,email,email_confirmed_at) values
('50000000-0000-4000-8000-000000000001','live-owner@example.invalid',now()),
('50000000-0000-4000-8000-000000000002','live-other@example.invalid',now()),
('50000000-0000-4000-8000-000000000003','live-student@example.invalid',now()),
('50000000-0000-4000-8000-000000000004','live-outsider@example.invalid',now());
update public.profiles set role='educator',status='active' where id in ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002');
update public.profiles set status='active' where id in ('50000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000004');
insert into public.courses(id,title,academic_level,teaching_locale,status) values ('50000000-0000-4000-8000-000000000011','Live mathematics','UG','en','published');
insert into public.course_educators values ('50000000-0000-4000-8000-000000000011','50000000-0000-4000-8000-000000000001');
insert into public.batches(id,course_id,title,capacity) values ('50000000-0000-4000-8000-000000000012','50000000-0000-4000-8000-000000000011','Live batch',10);
insert into public.enrollments(batch_id,student_id,status) values ('50000000-0000-4000-8000-000000000012','50000000-0000-4000-8000-000000000003','approved');
select ok(not has_table_privilege('anon','public.live_classes','SELECT'),'anonymous cannot see classes');
select ok(not has_function_privilege('anon','public.schedule_live_class(uuid,text,timestamptz,timestamptz,text)','EXECUTE'),'anonymous cannot schedule');
set local role authenticated;
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select throws_ok($q$select public.schedule_live_class('50000000-0000-4000-8000-000000000012','Lesson',now()+interval '1 day',now()+interval '25 hours','https://meet.google.com/abc-defg-hij')$q$,'42501','Not authorized','MFA required');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.schedule_live_class('50000000-0000-4000-8000-000000000012','Lesson',now()+interval '1 day',now()+interval '25 hours','https://meet.google.com/abc-defg-hij')$q$,'42501','Not authorized','unassigned teacher denied');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.schedule_live_class('50000000-0000-4000-8000-000000000012','Lesson',now()+interval '1 day',now()+interval '25 hours','https://example.invalid/abc-defg-hij')$q$,'22023','Invalid class','external link rejected');
select lives_ok($q$select public.schedule_live_class('50000000-0000-4000-8000-000000000012','Lesson',now()+interval '1 day',now()+interval '25 hours','https://meet.google.com/abc-defg-hij')$q$,'assigned educator schedules');
select throws_ok($q$select public.schedule_live_class('50000000-0000-4000-8000-000000000012','Overlap',now()+interval '1 day',now()+interval '25 hours','https://meet.google.com/abc-defg-hij')$q$,'22023','Class overlaps','overlap denied');
select is((select count(*) from public.live_classes),1::bigint,'assigned educator sees class');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.live_classes),1::bigint,'approved student sees class');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.live_classes),0::bigint,'unenrolled student cannot see link');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.live_classes),0::bigint,'unassigned educator cannot see link');
reset role;
select is((select count(*) from private.academic_audit where action='live_class_create' and actor_id='50000000-0000-4000-8000-000000000001'),1::bigint,'successful scheduling audited');

select ok(not has_column_privilege('authenticated','public.live_classes','meet_url','select'),'meeting URL is not available via table reads');
insert into auth.sessions(id,user_id,created_at,updated_at,not_after)
select ('50000000-0000-4000-8000-00000000002'||i)::uuid,
 ('50000000-0000-4000-8000-00000000000'||i)::uuid,now(),now(),now()+interval '1 hour'
from generate_series(1,4) i;
insert into private.registered_devices(id,user_id,credential_digest,display_label)
select ('50000000-0000-4000-8000-00000000003'||i)::uuid,
 ('50000000-0000-4000-8000-00000000000'||i)::uuid,repeat(i::text,64),'Disposable class browser'
from generate_series(1,4) i;
insert into private.device_sessions(session_id,user_id,device_id)
select ('50000000-0000-4000-8000-00000000002'||i)::uuid,
 ('50000000-0000-4000-8000-00000000000'||i)::uuid,
 ('50000000-0000-4000-8000-00000000003'||i)::uuid from generate_series(1,4) i;
do $$
begin
 perform set_config('sb_test.class',(select id::text from public.live_classes where title='Lesson'),true);
end $$;
update public.live_classes set starts_at=now()-interval '1 minute',ends_at=now()+interval '1 hour'
where id=current_setting('sb_test.class')::uuid;

set local role authenticated;
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"50000000-0000-4000-8000-000000000021"}';
select is(public.educator_live_class_link(current_setting('sb_test.class')::uuid),
 'https://meet.google.com/abc-defg-hij','assigned educator can access the host link');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"50000000-0000-4000-8000-000000000023"}';
select is(public.request_live_class_join(current_setting('sb_test.class')::uuid),null::text,'student cannot join before start');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"50000000-0000-4000-8000-000000000021"}';
select is(public.control_live_class(current_setting('sb_test.class')::uuid,0,'start'),'updated','assigned educator starts the class');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"50000000-0000-4000-8000-000000000023"}';
select is(public.request_live_class_join(current_setting('sb_test.class')::uuid),'https://meet.google.com/abc-defg-hij','admitted enrolled student can join an ongoing class');
select is(public.request_live_class_join(current_setting('sb_test.class')::uuid),'https://meet.google.com/abc-defg-hij','student can request the live link again');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"50000000-0000-4000-8000-000000000024"}';
select is(public.request_live_class_join(current_setting('sb_test.class')::uuid),null::text,'outsider never receives the meeting link');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"50000000-0000-4000-8000-000000000021"}';
select ok((select requested_at is not null and attendance_status is null from public.educator_class_attendance(current_setting('sb_test.class')::uuid)),
 'a join request remains distinct from teacher-attested attendance');
select is(public.control_live_class(current_setting('sb_test.class')::uuid,1,'end'),'updated','assigned educator closes the class');
select is(public.mark_class_attendance(current_setting('sb_test.class')::uuid,
 '50000000-0000-4000-8000-000000000003','present'),'updated','educator records attendance after close');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1","session_id":"50000000-0000-4000-8000-000000000023"}';
select is((select attendance_status from public.my_recent_class_attendance()),'present','student sees own attendance');
select is(public.request_live_class_join(current_setting('sb_test.class')::uuid),null::text,'student cannot reopen an ended class');
set local request.jwt.claims='{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"50000000-0000-4000-8000-000000000024"}';
select is((select count(*) from public.my_recent_class_attendance()),0::bigint,'outsider cannot see the attendance record');
select * from finish();
rollback;

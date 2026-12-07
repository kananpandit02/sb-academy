begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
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
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users(id,email,email_confirmed_at) values
('20000000-0000-4000-8000-000000000001','staff-mfa@example.invalid',now()),
('20000000-0000-4000-8000-000000000002','student-mfa@example.invalid',now());
update public.profiles set role='educator',status='active' where id='20000000-0000-4000-8000-000000000001';
update public.profiles set status='active' where id='20000000-0000-4000-8000-000000000002';
insert into public.courses(id,title,academic_level,teaching_locale,status) values
('20000000-0000-4000-8000-000000000011','MFA Published','other','en','published'),
('20000000-0000-4000-8000-000000000012','MFA Draft','other','en','draft');
insert into public.course_educators(course_id,educator_id) values ('20000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.courses where id in ('20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000012')),0::bigint,'AAL1 educator denied academic courses');
select is((select count(*) from public.course_educators where educator_id=auth.uid()),0::bigint,'AAL1 educator denied assignments');
select is((select count(*) from public.profiles where id=auth.uid()),1::bigint,'AAL1 educator can read own profile for onboarding');
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.courses where id in ('20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000012')),2::bigint,'AAL2 educator retains authorized courses');
select is((select count(*) from public.course_educators where educator_id=auth.uid()),1::bigint,'AAL2 educator retains assigned course');
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.courses where id='20000000-0000-4000-8000-000000000011'),1::bigint,'Student retains published course at AAL1');
select is((select count(*) from public.courses where id='20000000-0000-4000-8000-000000000012'),0::bigint,'Student denied draft');
reset role;
update public.profiles set status='suspended' where id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.courses where id='20000000-0000-4000-8000-000000000011'),0::bigint,'Suspended educator denied despite AAL2');
reset role;
select * from finish();
rollback;

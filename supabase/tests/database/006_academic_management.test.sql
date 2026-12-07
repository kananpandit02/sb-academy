begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
insert into auth.users(id,email,email_confirmed_at) values
('30000000-0000-4000-8000-000000000001','edu-one@example.invalid',now()),
('30000000-0000-4000-8000-000000000002','edu-two@example.invalid',now()),
('30000000-0000-4000-8000-000000000003','student-academic@example.invalid',now());
update public.profiles set role='educator',status='active' where id in ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002');
update public.profiles set status='active' where id='30000000-0000-4000-8000-000000000003';
select ok(not has_function_privilege('anon','public.create_educator_course(text,text,text,text)','EXECUTE'),'anonymous RPC denied');
set local role authenticated;
set local request.jwt.claims='{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select throws_ok($q$select public.create_educator_course('Synthetic Mathematics','','UG','en')$q$,'42501','Not authorized','AAL1 denied');
set local request.jwt.claims='{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.create_educator_course('Synthetic Mathematics','','UG','en')$q$,'42501','Not authorized','student denied');
set local request.jwt.claims='{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.create_educator_course('','','UG','en')$q$,'22023','Invalid course','empty title denied');
select lives_ok($q$select public.create_educator_course('Synthetic Mathematics','','UG','en')$q$,'educator creates course');
select is((select status::text from public.courses where title='Synthetic Mathematics'),'draft','course starts as draft');
select is((select count(*) from public.course_educators where educator_id=auth.uid() and course_id in (select id from public.courses where title='Synthetic Mathematics')),1::bigint,'creator assigned');
select lives_ok($q$select public.create_educator_batch((select id from public.courses where title='Synthetic Mathematics'),'Synthetic Batch',50)$q$,'assigned educator creates batch');
set local request.jwt.claims='{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.create_educator_batch('30000000-0000-4000-8000-000000000099','Unauthorized Batch',50)$q$,'42501','Not authorized','unassigned course denied');
reset role;
select is((select count(*) from private.academic_audit where actor_id='30000000-0000-4000-8000-000000000001'),2::bigint,'both creations audited');
select * from finish();
rollback;

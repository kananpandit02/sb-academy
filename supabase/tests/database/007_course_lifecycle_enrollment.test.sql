begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into auth.users(id,email,email_confirmed_at) values
('40000000-0000-4000-8000-000000000001','owner-beta@example.invalid',now()),
('40000000-0000-4000-8000-000000000002','other-beta@example.invalid',now()),
('40000000-0000-4000-8000-000000000003','student-one-beta@example.invalid',now()),
('40000000-0000-4000-8000-000000000004','student-two-beta@example.invalid',now()),
('40000000-0000-4000-8000-000000000005','pending-beta@example.invalid',now());
update public.profiles set role='educator',status='active' where id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002');
update public.profiles set status='active' where id in ('40000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000004');
insert into public.courses(id,title,academic_level,teaching_locale) values ('40000000-0000-4000-8000-000000000011','Beta course','UG','en');
insert into public.course_educators values ('40000000-0000-4000-8000-000000000011','40000000-0000-4000-8000-000000000001');
select ok(not has_function_privilege('anon','public.enroll_free_course(uuid)','EXECUTE'),'anonymous enrollment denied');
set local role authenticated;
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
select throws_ok($q$select public.publish_educator_course('40000000-0000-4000-8000-000000000011')$q$,'42501','Not authorized','publication requires MFA');
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok($q$select public.update_educator_course('40000000-0000-4000-8000-000000000011','Unauthorized','','UG','en')$q$,'42501','Not authorized','other teacher cannot edit');
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
select lives_ok($q$select public.update_educator_course('40000000-0000-4000-8000-000000000011','Beta revised','','UG','en')$q$,'assigned educator edits draft');
select throws_ok($q$select public.publish_educator_course('40000000-0000-4000-8000-000000000011')$q$,'22023','Batch required','publication requires batch');
select lives_ok($q$select public.create_educator_batch('40000000-0000-4000-8000-000000000011','Single seat',1)$q$,'create batch');
select lives_ok($q$select public.publish_educator_course('40000000-0000-4000-8000-000000000011')$q$,'publish course');
select throws_ok($q$select public.update_educator_course('40000000-0000-4000-8000-000000000011','Changed','','UG','en')$q$,'42501','Not authorized','published course not editable');
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal1"}';
select throws_ok($q$select public.enroll_free_course('40000000-0000-4000-8000-000000000011')$q$,'42501','Not authorized','pending student denied');
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}';
select is(public.enroll_free_course('40000000-0000-4000-8000-000000000011'),'enrolled','active student enrolled');
select is(public.enroll_free_course('40000000-0000-4000-8000-000000000011'),'already_enrolled','duplicate blocked');
set local request.jwt.claims='{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}';
select is(public.enroll_free_course('40000000-0000-4000-8000-000000000011'),'full','capacity enforced');
reset role;
select is((select count(*) from public.enrollments e join public.batches b on b.id=e.batch_id where b.course_id='40000000-0000-4000-8000-000000000011' and e.status='approved'),1::bigint,'only one approved enrollment');
select * from finish();
rollback;

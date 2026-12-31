-- Run inside a transaction. Uses temporary identities and always rolls back.
begin;
set local role anon;
do $$
begin
  if public.sb_v1_is_admin() is distinct from false then raise exception 'guest admin'; end if;
  perform id from public.sb_v1_tests where is_published;
  perform id from public.sb_v1_announcements where is_published;
end;
$$;
reset role;
insert into auth.users(id,email,email_confirmed_at) values
('10000000-1111-4111-8111-100000000001','v1-student@example.invalid',now()),
('10000000-1111-4111-8111-100000000002','v1-reviewer@example.invalid',now());
update public.profiles set role='admin',status='active' where id='10000000-1111-4111-8111-100000000002';
insert into auth.sessions(id,user_id) values ('10000000-1111-4111-8111-100000000003','10000000-1111-4111-8111-100000000002');
insert into public.sb_v1_payment_settings(id,upi_id) values(1,'fixture@invalid') on conflict do nothing;
set local role authenticated;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
insert into storage.objects (bucket_id,name,owner_id) values('payment-proofs','10000000-1111-4111-8111-100000000001/fixture.png','10000000-1111-4111-8111-100000000001');
set local role authenticated;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal2"}';
insert into public.sb_v1_test_series(id,title,category_name,access_type,price_inr,is_published)
values ('10000000-1111-4111-8111-100000000004','Fixture','JEE','paid',129,true);
insert into public.sb_v1_tests(id,series_id,title,is_published)
values ('10000000-1111-4111-8111-100000000005','10000000-1111-4111-8111-100000000004','Quiz',false);
insert into public.sb_v1_questions(test_id,prompt,options,correct_index)
values('10000000-1111-4111-8111-100000000005','1 + 1','["2","3"]',0);
update public.sb_v1_tests set is_published=true where id='10000000-1111-4111-8111-100000000005';
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$
begin
  if public.sb_v1_is_admin() or exists(select from public.sb_v1_questions) then raise exception 'student read answers'; end if;
  begin
    perform public.sb_v1_start_attempt('10000000-1111-4111-8111-100000000005');
    raise exception 'unexpected access';
  exception when others then if sqlerrm not like 'Access locked%' then raise; end if; end;
  begin
    perform public.sb_v1_review_payment(gen_random_uuid(),true,'invalid');
    raise exception 'student approved a payment';
  exception when others then if sqlerrm not like 'Unauthorized%' then raise; end if; end;
  if exists(select 1 from public.sb_v1_roster()) then raise exception 'directory leaked'; end if;
  begin
    insert into public.sb_v1_payment_submissions(student_id,series_id,amount_inr,utr_number,screenshot_path)
    values(auth.uid(),'10000000-1111-4111-8111-100000000004',129,'000000100002','10000000-1111-4111-8111-100000000001/missing.png');
    raise exception 'missing receipt accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.sb_v1_payment_submissions(student_id,series_id,amount_inr,utr_number,screenshot_path)
values(auth.uid(),'10000000-1111-4111-8111-100000000004',129,'000000100001','10000000-1111-4111-8111-100000000001/fixture.png');
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal2"}';
do $$ begin
 if not exists(select 1 from public.sb_v1_roster() where email='v1-student@example.invalid') then raise exception 'missing student'; end if;
end $$;
select public.sb_v1_review_payment(id,true,'fixture') from public.sb_v1_payment_submissions where utr_number='000000100001';
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$
declare t uuid := '10000000-1111-4111-8111-100000000005'; a jsonb; r jsonb;
begin
 a := public.sb_v1_start_attempt(t);
 if a->'questions'->0 ? 'correct_index' or a->>'attempt_id' <> public.sb_v1_start_attempt(t)->>'attempt_id' then raise exception 'invalid exam'; end if;
 r := public.sb_v1_submit_attempt((a->>'attempt_id')::uuid,jsonb_build_object(a->'questions'->0->>'id',0));
 if (r->>'score')::numeric is distinct from 4 or public.sb_v1_submit_attempt((a->>'attempt_id')::uuid,'{}') <> r then raise exception 'scoring'; end if;
 if not exists(select from public.sb_v1_get_test_leaderboard(t) where rank=1 and student_id=auth.uid())
    or jsonb_array_length(public.sb_v1_student_home()->'results') is distinct from 1 then raise exception 'results'; end if;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal1"}';
do $$ begin
 if public.sb_v1_is_admin() or exists (select 1 from public.sb_v1_payment_submissions where utr_number='000000100001')
    or exists (select 1 from storage.objects where bucket_id='payment-proofs' and name='10000000-1111-4111-8111-100000000001/fixture.png') then
    raise exception 'another user accessed private proof without MFA';
 end if;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if not public.sb_v1_presence() or exists(select 1 from public.sb_v1_directory()) then raise exception 'student privacy'; end if;
 begin
  perform public.sb_v1_set_block(auth.uid(),true);
  raise exception 'student changed access';
 exception when insufficient_privilege then null; end;
 begin
  perform public.sb_v1_report(auth.uid());
  raise exception 'student viewed report';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal2"}';
do $$
declare sid uuid:='10000000-1111-4111-8111-100000000001'; report jsonb;
begin
 if not exists (select from public.sb_v1_directory() where id=sid and last_seen is not null) then raise exception 'missing presence'; end if;
 report := public.sb_v1_report(sid);
 if report#>>'{topics,0,correct}' is distinct from '1' or jsonb_array_length(report->'attempts')<>1 then raise exception 'wrong analytics'; end if;
 perform public.sb_v1_set_block(sid,true);
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if public.sb_v1_presence() or exists(select from public.sb_v1_attempts) then raise exception 'blocked student access'; end if;
 begin
   perform public.sb_v1_start_attempt('10000000-1111-4111-8111-100000000005');
   raise exception 'blocked student started test';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal2"}';
select public.sb_v1_set_block('10000000-1111-4111-8111-100000000001',false);
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if not public.sb_v1_presence() or not exists(select from public.sb_v1_attempts) then raise exception 'unblock failed'; end if;
end $$;
do $$ begin
 if public.sb_v1_review((select id from public.sb_v1_attempts limit 1)) <> '[]'::jsonb then raise exception 'unreleased solutions'; end if;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000002","session_id":"10000000-1111-4111-8111-100000000003","aal":"aal2"}';
update public.sb_v1_tests set solutions_released=true where id='10000000-1111-4111-8111-100000000005';
do $$ begin
 if public.sb_v1_review((select id from public.sb_v1_attempts where test_id='10000000-1111-4111-8111-100000000005')) <> '[]'::jsonb then raise exception 'other user solutions'; end if;
end $$;
set local request.jwt.claims='{"sub":"10000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if public.sb_v1_review((select id from public.sb_v1_attempts limit 1)) #>> '{0,correct}' is distinct from '0' then raise exception 'missing solution'; end if;
end $$;
select 'passed' as v1_lifecycle;
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
select ok((select relrowsecurity from pg_class where oid='private.otp_requests'::regclass),'request table has RLS');
select ok(not has_table_privilege('authenticated','private.otp_requests','SELECT'),'requests private');
select ok(not has_function_privilege('anon','public.reserve_otp_request(text,text,text)','EXECUTE'),'anonymous cannot reserve');
select ok(not has_function_privilege('authenticated','public.reserve_otp_attempt(uuid,text,text)','EXECUTE'),'client cannot reserve attempts');
select ok(has_function_privilege('service_role','public.reserve_otp_request(text,text,text)','EXECUTE'),'trusted backend can reserve');
create temp table otp_test as select * from public.reserve_otp_request('registration',repeat('a',64),repeat('b',64));
select ok((select allowed from otp_test),'first request allowed');
select ok(not (select allowed from public.reserve_otp_request('registration',repeat('a',64),repeat('b',64))),'cooldown enforced');
select ok((select allowed from public.reserve_otp_request('recovery',repeat('a',64),repeat('b',64))),'separate recovery quota');
select ok(not public.reserve_otp_attempt((select challenge_id from otp_test),'recovery',repeat('a',64)),'wrong purpose denied');
select ok(not public.reserve_otp_attempt((select challenge_id from otp_test),'registration',repeat('c',64)),'wrong email denied');
select ok(public.reserve_otp_attempt((select challenge_id from otp_test),'registration',repeat('a',64)),'first verification attempt allowed');
update private.otp_requests set attempts=5 where id=(select challenge_id from otp_test);
select ok(not public.reserve_otp_attempt((select challenge_id from otp_test),'registration',repeat('a',64)),'sixth attempt denied');
select ok(public.close_otp_challenge((select challenge_id from otp_test),'registration',repeat('a',64)),'challenge can be closed');
select ok(not public.reserve_otp_attempt((select challenge_id from otp_test),'registration',repeat('a',64)),'closed challenge denied');
insert into private.otp_requests(purpose,email_key,ip_key,requested_at)
select 'registration',repeat('d',64),repeat('b',64),clock_timestamp()-make_interval(mins=>i*2) from generate_series(1,3) i;
select ok(not (select allowed from public.reserve_otp_request('registration',repeat('d',64),repeat('b',64))),'three requests in fifteen minutes denied');
insert into private.otp_requests(purpose,email_key,ip_key,requested_at)
select 'recovery',repeat('e',64),repeat('b',64),clock_timestamp()-make_interval(hours=>i) from generate_series(1,5) i;
select ok(not (select allowed from public.reserve_otp_request('recovery',repeat('e',64),repeat('b',64))),'five requests in rolling day denied');
insert into private.otp_requests(purpose,email_key,ip_key,requested_at) values('registration',repeat('f',64),repeat('b',64),clock_timestamp()-interval '6 minutes');
select ok(not public.reserve_otp_attempt((select id from private.otp_requests where email_key=repeat('f',64)),'registration',repeat('f',64)),'expired challenge denied');
select * from finish();
rollback;

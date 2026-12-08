begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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
('a1000000-0000-4000-8000-000000000012','a1000000-0000-4000-8000-000000000002',now(),now(),now()+interval '1 hour');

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

select * from finish();
rollback;

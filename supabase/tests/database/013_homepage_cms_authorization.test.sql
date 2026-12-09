begin;
create extension if not exists pgtap with schema extensions;
select plan(14);
insert into auth.users(id,email,email_confirmed_at)
values('d1000000-0000-4000-8000-000000000001','cms-editor@example.invalid',now());
update public.profiles set role='developer',status='active' where id='d1000000-0000-4000-8000-000000000001';
insert into public.account_role_memberships(user_id,role) values('d1000000-0000-4000-8000-000000000001','admin');
insert into auth.sessions(id,user_id,created_at,updated_at,not_after,aal) values
('d1000000-0000-4000-8000-000000000011','d1000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour','aal2'),
('d1000000-0000-4000-8000-000000000012','d1000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 hour','aal1');
insert into private.registered_devices(id,user_id,credential_digest,display_label)
values('d1000000-0000-4000-8000-000000000021','d1000000-0000-4000-8000-000000000001',repeat('d',64),'Disposable CMS browser');
insert into private.device_sessions(session_id,user_id,device_id)
select id,user_id,'d1000000-0000-4000-8000-000000000021' from auth.sessions
where user_id='d1000000-0000-4000-8000-000000000001';

select ok(not has_function_privilege('authenticated','public.sb_save_homepage_draft(uuid,uuid,text,public.account_role,text,jsonb)','execute'),'client cannot invoke the CMS writer');
select ok(not has_function_privilege('service_role','public.sb_save_homepage_draft(uuid,text,jsonb)','execute'),'writer without provider session is retired');
set local role service_role;
select throws_ok($q$select public.sb_save_homepage_draft('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('e',64),'admin','en','{"schemaVersion":1,"sections":[]}')$q$,'42501','Not authorized','unrecognized device is rejected');
select throws_ok($q$select public.sb_save_homepage_draft('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000012',
 repeat('d',64),'admin','en','{"schemaVersion":1,"sections":[]}')$q$,'42501','Not authorized','password-only provider session is rejected');
select throws_ok($q$select public.sb_save_homepage_draft('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('d',64),'super_admin','en','{"schemaVersion":1,"sections":[]}')$q$,'42501','Not authorized','unassigned workspace is rejected');
do $$
declare locale text;
begin
 foreach locale in array array['en','bn','hi'] loop
  perform set_config('sb_test.cms_'||locale,public.sb_save_homepage_draft(
   'd1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',repeat('d',64),
   'admin',locale,'{"schemaVersion":1,"sections":[]}')::text,true);
 end loop;
end $$;
reset role;

set local role anon;
select is((select count(*) from public.homepage_versions),0::bigint,'anonymous visitors cannot see drafts');
set local role authenticated;
set local request.jwt.claims='{"sub":"d1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","session_id":"d1000000-0000-4000-8000-000000000011"}';
set local request.headers='{"x-sb-workspace":"admin"}';
select is((select count(*) from public.homepage_versions),3::bigint,'selected administrator can read multilingual drafts');
set local request.headers='{"x-sb-workspace":"developer"}';
select is((select count(*) from public.homepage_versions),0::bigint,'developer workspace cannot see drafts');
set local role service_role;
select ok(public.sb_publish_homepage('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('d',64),'admin','en',current_setting('sb_test.cms_en')::uuid,null),'publishes English content');
select ok(public.sb_publish_homepage('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('d',64),'admin','bn',current_setting('sb_test.cms_bn')::uuid,null),'publishes Bengali content');
select ok(public.sb_publish_homepage('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('d',64),'admin','hi',current_setting('sb_test.cms_hi')::uuid,null),'publishes Hindi content');
select ok(not public.sb_publish_homepage('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000011',
 repeat('d',64),'admin','en',current_setting('sb_test.cms_en')::uuid,null),'stale publication is rejected');
set local role anon;
select is((select count(*) from public.homepage_versions),3::bigint,'visitors see the published locales');
reset role;
select is((select count(*) from private.homepage_publication_audit where actor_id='d1000000-0000-4000-8000-000000000001'),
 3::bigint,'successful publications are audited');
select * from finish();
rollback;

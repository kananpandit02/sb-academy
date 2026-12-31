// Run from the repo root with @electric-sql/pglite on NODE_PATH. Uses only synthetic data.
const {PGlite}=require('@electric-sql/pglite'),fs=require('fs');
(async()=>{
 const db=await PGlite.create();
 const one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002';
 await db.exec(`create schema auth; create schema private; create role anon; create role authenticated;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
 create table public.profiles(id uuid primary key,role text,status text,display_name text);
 create table public.account_role_memberships(user_id uuid,role text,granted_by uuid,primary key(user_id,role));
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('test.aal'),'session_id',auth.uid())$$;
 create function private.workspace_role(r text) returns text language sql as $$select r$$;
 create function private.sb_staff_session() returns boolean language sql as $$select auth.jwt()->>'aal'='aal2'$$;
 grant usage on schema private to authenticated;
 insert into auth.users values('${one}','owner@example.test',now()),('${two}','member@example.test',now());
 insert into auth.sessions select id,id,null from auth.users;
 insert into public.profiles values('${one}','super_admin','active','Owner'),('${two}','educator','active','Member');`);
 await db.exec(fs.readFileSync('supabase/migrations/20261231020000_admin_team.sql','utf8'));
 await db.exec(fs.readFileSync('tests/sql/admin-team-local.sql','utf8'));
 console.log('Local role and invitation lifecycle passed');
 await db.close()
})().catch(e=>{console.log(e.message,e.where,e.detail);process.exitCode=1})

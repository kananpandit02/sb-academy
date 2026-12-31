// Run from repository root. Only in-memory PostgreSQL with synthetic Auth and Storage tables.
// PGlite 0.3.16 is installed separately from the app. No environment files or network.
const path=require('node:path'),fs=require('node:fs');
const root=process.env.SB_PGLITE_DIR || path.join(require('node:os').tmpdir(),'sb-video-check-v2/node_modules/@electric-sql/pglite');
const {PGlite}=require(root);
const {pgcrypto}=require(root+'/dist/contrib/pgcrypto.cjs');
(async()=>{
const db=new PGlite({extensions:{pgcrypto}});
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema private; create schema storage;
grant usage on schema auth,storage to authenticated,anon;
grant usage on schema private to authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb,created_at timestamptz default now(),last_sign_in_at timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table public.profiles(id uuid primary key,role text default 'student',status text default 'active',display_name text,locale text default 'bn');
create function private.seed_profile() returns trigger language plpgsql as $$begin insert into profiles(id) values(new.id);return new;end$$;
create trigger seed after insert on auth.users for each row execute function private.seed_profile();
create table public.account_role_memberships(user_id uuid,role text);
create function private.workspace_role(text) returns text language sql as $$select $1$$;
create function private.recording_object_allowed(text,boolean) returns boolean language sql as $$select false$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner_id text);
alter table storage.objects enable row level security;
grant select,insert on storage.objects to authenticated;
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
`);
const dir='supabase/migrations/';
for(const name of fs.readdirSync(dir).filter(n=>n.startsWith('2026123')&&n.endsWith('.sql')).sort()){
 console.log(name);await db.exec(fs.readFileSync(dir+name,'utf8'));
}
const test=fs.readFileSync('tests/sql/v1-lifecycle.sql','utf8');
await db.exec(test);
console.log('PASS v1 lifecycle');
await db.exec(fs.readFileSync('tests/sql/v2-connections.sql','utf8'));
console.log('PASS v2 controls, pending, payment, grant, expiry, revoke, video home, click summary');
await db.close();
})().catch(e=>{console.error(e.message,e.where,e.detail,e.hint,e.position,e.query?.slice(Math.max(0,+e.position-60),+e.position+60));process.exitCode=1});

-- Read-only preflight for an operator-confirmed development database.
-- psql -X -v ON_ERROR_STOP=1 -f tests/sql/h06-staging-preflight.sql
begin read only;
select current_database() as database_name, current_setting('server_version') as postgres_version;
select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity as rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','private') and c.relkind in ('r','p')
order by 1,2;
select n.nspname as schema_name,p.proname,pg_get_function_identity_arguments(p.oid) as arguments,
has_function_privilege('anon',p.oid,'EXECUTE') as anonymous_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','private') and p.prosecdef
order by 1,2,3;
select id,public,file_size_limit,allowed_mime_types from storage.buckets order by id;
select schemaname,tablename,policyname,roles,cmd from pg_policies
where schemaname in ('public','private','storage') order by 1,2,3;
do $preflight$
declare missing text[];
begin
 select array_agg(t) into missing from unnest(array[
 'public.profiles','public.courses','public.batches','public.enrollments',
 'public.test_series','public.assessment_attempts','public.assessments',
 'private.assessment_keys','auth.sessions','storage.buckets','storage.objects'
 ]) t where to_regclass(t) is null;
 if missing is not null then raise exception 'Missing baseline dependencies: %',missing; end if;
 if to_regtype('public.account_role') is null then raise exception 'Missing account_role enum';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','private') and c.relkind in ('r','p') and not c.relrowsecurity)
 then raise exception 'Application table without RLS';end if;
 if exists(select 1 from storage.buckets where public) then
 raise exception 'Public storage bucket requires review';end if;
end $preflight$;
rollback;

-- Read-only release assertions. Run against a migrated test database.
begin;
do $audit$
begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind in ('r','p') and not c.relrowsecurity) then raise exception 'RLS missing'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relkind in ('r','p') and (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) then raise exception 'Private table privileges exposed';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and c.relname not in ('homepage_publications','homepage_versions') and has_table_privilege('anon',c.oid,'SELECT')) then raise exception 'Unexpected anonymous table read';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname ~ '(advanced|assessment|assignment|material|class_|enroll|rank)' and has_function_privilege('anon',p.oid,'EXECUTE')) then raise exception 'Anonymous academic RPC access';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('reserve_assignment_attachment','reserve_class_recording','reserve_material_v2','sb_recover_advanced_exam','sb_finalize_expired_advanced_attempts','submit_assignment_document') and has_function_privilege('authenticated',p.oid,'EXECUTE')) then raise exception 'Restricted RPC exposed';end if;
end;
$audit$;
select 'Five catalog security assertions passed' as evidence;
rollback;

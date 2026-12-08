-- Run only against an isolated database after applying all H06 candidate SQL.
-- No grants or production changes. Assertions fail the transaction on regression.
begin;
do $$
declare signature text; role_name text; fn oid; relation_name text; rel oid;
begin
 foreach signature in array array[
 'public.advanced_grading_queue(uuid,uuid)',
 'public.advanced_grading_detail(uuid)',
 'public.save_advanced_grade_draft(uuid,integer,uuid,numeric,text)',
 'public.commit_advanced_grades(uuid,integer,boolean)',
 'public.educator_exam_attachment_catalog(uuid,uuid)',
 'public.educator_exam_attachment_path(uuid)',
 'public.correct_advanced_grade(uuid,uuid,integer,numeric,text,text,boolean)',
 'public.release_advanced_exam_results(uuid,boolean)',
 'public.my_advanced_results(uuid)',
 'public.my_advanced_scorecard(uuid)',
 'public.advanced_exam_statistics(uuid)',
 'public.my_advanced_exam_rank(uuid)',
 'public.my_advanced_scope_rank(uuid,text)',
 'public.my_advanced_subject_rank(uuid)',
 'public.my_advanced_series_performance(uuid)',
 'public.sb_finalize_expired_advanced_attempts()',
 'private.snapshot_advanced_rank()',
 'private.guard_advanced_subject()'
 ] loop
 fn:=to_regprocedure(signature);
 if fn is null then raise exception 'Missing candidate function: %',signature;end if;
 if not exists(select 1 from pg_proc p where p.oid=fn and p.prosecdef and exists(select 1 from unnest(p.proconfig) c where c in ('search_path=""','search_path='))) then
 raise exception 'Unsafe definer configuration: %',signature;end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
 if has_function_privilege(role_name,fn,'EXECUTE') then raise exception 'Unexpected execution grant: % to %',signature,role_name;end if;
 end loop;
 if exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=fn and a.grantee=0 and a.privilege_type='EXECUTE') then
 raise exception 'PUBLIC execution grant: %',signature;end if;
 end loop;
 foreach relation_name in array array['private.advanced_rank_eligibility','private.advanced_rank_snapshots','private.advanced_exam_result_audit','private.advanced_exam_subjects'] loop
 rel:=to_regclass(relation_name);
 if rel is null then raise exception 'Missing candidate table: %',relation_name;end if;
 if not exists(select 1 from pg_class where oid=rel and relrowsecurity) then raise exception 'RLS disabled: %',relation_name;end if;
 foreach role_name in array array['anon','authenticated'] loop
 if has_table_privilege(role_name,rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Unexpected table grant: % to %',relation_name,role_name;end if;
 end loop;
 if exists(select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where c.oid=rel and a.grantee=0) then
 raise exception 'PUBLIC table grant: %',relation_name;end if;
 end loop;
end $$;
rollback;

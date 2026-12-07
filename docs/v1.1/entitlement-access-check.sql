-- Candidate; depends on access-entitlements-foundation.sql.
begin;
create function private.has_learning_entitlement(p_course uuid,p_series uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select num_nonnulls(p_course,p_series)=1 and exists(
 select 1 from public.learning_entitlements e
 join public.profiles p on p.id=e.student_id
 where p.id=(select auth.uid()) and p.role='student' and p.status='active'
 and e.course_id is not distinct from p_course
 and e.series_id is not distinct from p_series
 and e.revoked_at is null and e.starts_at<=statement_timestamp()
 and (e.ends_at is null or e.ends_at>statement_timestamp())
 )
$$;
revoke all on function private.has_learning_entitlement(uuid,uuid) from public,anon,authenticated;
-- No client execute grant yet. Integrate into reviewed academic guards first.
-- Independent series access must not confer access to an entire batch.
commit;

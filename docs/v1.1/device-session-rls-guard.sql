-- Candidate only; do not apply to production.
-- Requires device-session-foundation.sql. This predicate is suitable for
-- restrictive RLS policies after all legitimate sessions have been admitted.
begin;
create function private.has_admitted_session()
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from private.device_sessions ds
  join private.registered_devices d on d.id=ds.device_id and d.user_id=ds.user_id
  join auth.sessions a on a.id=ds.session_id and a.user_id=ds.user_id
  join public.profiles p on p.id=ds.user_id
  where ds.user_id=(select auth.uid())
   and ds.session_id::text=(select auth.jwt()->>'session_id')
   and (a.not_after is null or a.not_after>statement_timestamp())
   and ds.revoked_at is null and d.revoked_at is null and p.status='active'
   and (p.role='student' or (select auth.jwt()->>'aal')='aal2')
 );
$$;
revoke all on function private.has_admitted_session() from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.has_admitted_session() to authenticated;
-- Do not expose private schema in the Data API.
-- This helper validates the signed JWT session claim, not the HTTP-only device
-- cookie. The server guard must additionally verify the device credential.
-- No restrictive policies are installed here: admission bootstrap, MFA,
-- recovery, every academic RPC and storage access must be tested first.
-- Existing tokens for revoked registry sessions fail this predicate even if
-- their provider-issued expiry has not elapsed.
commit;

-- Candidate only; depends on device-session-foundation.sql.
-- Internal validation helper. Do not enable enforcement until all protected
-- routes and database policies have been migrated and tested.
begin;
create function private.is_admitted_device_session(p_user uuid,p_session uuid,p_digest text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1
  from private.device_sessions ds
  join private.registered_devices d on d.id=ds.device_id and d.user_id=ds.user_id
  join auth.sessions a on a.id=ds.session_id and a.user_id=ds.user_id
  join public.profiles p on p.id=ds.user_id
  where ds.user_id=p_user and ds.session_id=p_session
   and (a.not_after is null or a.not_after>statement_timestamp())
   and d.credential_digest=p_digest and d.revoked_at is null
   and ds.revoked_at is null and p.status='active'
 );
$$;
revoke all on function private.is_admitted_device_session(uuid,uuid,text) from public,anon,authenticated;

create function private.revoke_device_session(p_user uuid,p_session uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.profiles where id=p_user for update;
 if not found then return false; end if;
 update private.device_sessions set revoked_at=now()
 where user_id=p_user and session_id=p_session and revoked_at is null;
 return found;
end;
$$;
revoke all on function private.revoke_device_session(uuid,uuid) from public,anon,authenticated;
-- Trusted callers must obtain the account and session from verified auth claims.
-- These helpers never grant access to a workspace or replace existing MFA/RLS.
-- Registry revocation does not itself revoke Supabase refresh/access tokens.
commit;

-- Candidate only. Apply after device-session foundation, admission and validation.
-- Service-role-only RPC bridge. Never pass browser-supplied identity to these functions.
begin;
create function public.sb_admit_device(p_user uuid,p_session uuid,p_digest text,p_label text)
returns text language sql security invoker set search_path='' as $$
 select private.admit_device_session(p_user,p_session,p_digest,p_label);
$$;
create function public.sb_validate_device(p_user uuid,p_session uuid,p_digest text)
returns boolean language sql stable security invoker set search_path='' as $$
 select private.is_admitted_device_session(p_user,p_session,p_digest);
$$;
revoke all on function public.sb_admit_device(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.sb_validate_device(uuid,uuid,text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.admit_device_session(uuid,uuid,text,text) to service_role;
grant execute on function private.is_admitted_device_session(uuid,uuid,text) to service_role;
grant select,insert,update on private.registered_devices,private.device_sessions to service_role;
grant select on private.device_policy_settings to service_role;
grant select on auth.sessions to service_role;
grant execute on function public.sb_admit_device(uuid,uuid,text,text) to service_role;
grant execute on function public.sb_validate_device(uuid,uuid,text) to service_role;
-- Verify service-role permissions, including profile row locking, in isolated DB.
-- Existing public policies remain unchanged; do not treat this as complete enforcement.
commit;

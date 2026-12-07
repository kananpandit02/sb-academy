-- Candidate only: apply after device-session-api.sql and validation helpers.
-- Only the trusted backend may call these RPCs with verified account identity.
begin;
create function public.sb_list_devices(p_user uuid,p_session uuid,p_digest text)
returns table(device_id uuid,display_label text,created_at timestamptz,last_seen_at timestamptz,is_current boolean,active_sessions bigint)
language sql stable security invoker set search_path='' as $$
 select d.id,d.display_label,d.created_at,d.last_seen_at,
 exists(select 1 from private.device_sessions c where c.session_id=p_session and c.device_id=d.id and c.user_id=p_user and c.revoked_at is null),
 (select count(*) from private.device_sessions ds join auth.sessions a on a.id=ds.session_id and a.user_id=ds.user_id
 where ds.device_id=d.id and ds.user_id=p_user and ds.revoked_at is null)
 from private.registered_devices d
 where d.user_id=p_user and d.revoked_at is null
 and private.is_admitted_device_session(p_user,p_session,p_digest)
 order by d.last_seen_at desc;
$$;
create function public.sb_remove_device(p_user uuid,p_session uuid,p_digest text,p_device uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.profiles where id=p_user for update;
 if not found or not private.is_admitted_device_session(p_user,p_session,p_digest) then return false; end if;
 -- Require explicit sign-out for the current device, not remote removal.
 if exists(select 1 from private.device_sessions where session_id=p_session and user_id=p_user and device_id=p_device) then return false;end if;
 return private.revoke_registered_device(p_user,p_device);
end;$$;
revoke all on function public.sb_list_devices(uuid,uuid,text),public.sb_remove_device(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.sb_list_devices(uuid,uuid,text),public.sb_remove_device(uuid,uuid,text,uuid) to service_role;
grant execute on function private.revoke_registered_device(uuid,uuid) to service_role;
-- Registry removal is not provider-level logout; enforce registry checks across
-- protected routes and database policies before exposing controls to users.
commit;

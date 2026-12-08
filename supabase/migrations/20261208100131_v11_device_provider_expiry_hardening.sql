create or replace function private.admit_device_session(p_user uuid,p_session uuid,p_digest text,p_label text)
returns text language plpgsql security invoker set search_path='' as $$
declare
 profile_role text; device uuid; existing private.device_sessions%rowtype;
 device_limit integer; session_limit integer; device_count integer; session_count integer; cooldown integer;
begin
 if p_user is null or p_session is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
 or p_label is null or length(trim(p_label)) not between 1 and 120 then return 'invalid'; end if;
 select role::text into profile_role from public.profiles where id=p_user and status='active' for update;
 if not found then return 'inactive'; end if;
 if not exists(select 1 from auth.sessions where id=p_session and user_id=p_user and (not_after is null or not_after>statement_timestamp())) then return 'invalid_session'; end if;
 -- Conservative student limits until verified premium entitlements are connected.
 select min(s.registered_devices),min(s.simultaneous_sessions) into device_limit,session_limit
 from private.device_policy_settings s
 where s.policy_group in (
 select case when r.role='student' then 'free_student' else r.role end
 from (select profile_role as role union select m.role::text from public.account_role_memberships m where m.user_id=p_user) r
 );
 if device_limit is null or session_limit is null then return 'policy_unavailable'; end if;
 select id into device from private.registered_devices where user_id=p_user and credential_digest=p_digest and revoked_at is null;
 select * into existing from private.device_sessions where session_id=p_session;
 if found then
  if existing.user_id<>p_user or existing.revoked_at is not null or device is null or existing.device_id<>device then return 'session_denied'; end if;
  update private.device_sessions set last_seen_at=now() where session_id=p_session;
  update private.registered_devices set last_seen_at=now() where id=device;
  return 'admitted';
 end if;
 if device is null and exists(select 1 from private.registered_devices where user_id=p_user and credential_digest=p_digest) then return 'device_revoked'; end if;
 select count(*) into device_count from private.registered_devices where user_id=p_user and revoked_at is null;
 if device is null and device_count>=device_limit then return 'device_limit'; end if;
 if device is null then
  select cooldown_minutes into cooldown from private.device_replacement_policy where singleton;
  if cooldown is null then return 'policy_unavailable'; end if;
  if exists(select 1 from private.registered_devices where user_id=p_user and revoked_at>clock_timestamp()-make_interval(mins=>cooldown)) then return 'replacement_cooldown'; end if;
 end if;
 select count(*) into session_count from private.device_sessions ds join auth.sessions a on a.id=ds.session_id and a.user_id=ds.user_id
 where ds.user_id=p_user and ds.revoked_at is null and (a.not_after is null or a.not_after>statement_timestamp());
 if session_count>=session_limit then return 'session_limit'; end if;
 if device is null then
  insert into private.registered_devices(user_id,credential_digest,display_label) values(p_user,p_digest,trim(p_label)) returning id into device;
  insert into private.device_security_events(user_id,device_id,session_id,event_type) values(p_user,device,p_session,'device_registered');
 end if;
 insert into private.device_sessions(session_id,user_id,device_id) values(p_session,p_user,device);
 insert into private.device_security_events(user_id,device_id,session_id,event_type) values(p_user,device,p_session,'session_admitted');
 update private.registered_devices set last_seen_at=now() where id=device;
 return 'admitted';
end;$$;
create or replace function public.sb_list_devices(p_user uuid,p_session uuid,p_digest text)
returns table(device_id uuid,display_label text,created_at timestamptz,last_seen_at timestamptz,is_current boolean,active_sessions bigint)
language sql stable security invoker set search_path='' as $$
 select d.id,d.display_label,d.created_at,d.last_seen_at,
 exists(select 1 from private.device_sessions c where c.session_id=p_session and c.device_id=d.id and c.user_id=p_user and c.revoked_at is null),
 (select count(*) from private.device_sessions ds join auth.sessions a on a.id=ds.session_id and a.user_id=ds.user_id
 where ds.device_id=d.id and ds.user_id=p_user and ds.revoked_at is null and (a.not_after is null or a.not_after>statement_timestamp()))
 from private.registered_devices d
 where d.user_id=p_user and d.revoked_at is null
 and private.is_admitted_device_session(p_user,p_session,p_digest)
 order by d.last_seen_at desc;
$$;
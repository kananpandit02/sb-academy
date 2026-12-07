-- Candidate only. Requires device-session-foundation.sql and account-role-foundation.sql.
-- Internal trusted transaction helpers; no client execution grants.
begin;
-- Account-wide replacement cooldown, configurable by trusted administrator only.
create table private.device_replacement_policy (
 singleton boolean primary key default true check(singleton),
 cooldown_minutes integer not null check(cooldown_minutes between 0 and 10080)
);
insert into private.device_replacement_policy values(true,1440);
alter table private.device_replacement_policy enable row level security;
revoke all on private.device_replacement_policy from public,anon,authenticated;
grant select on private.device_replacement_policy to service_role;

create table private.device_security_events (
 id bigint generated always as identity primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 device_id uuid not null,
 session_id uuid,
 event_type text not null check(event_type in ('device_registered','session_admitted','device_removed')),
 occurred_at timestamptz not null default clock_timestamp(),
 foreign key(user_id,device_id) references private.registered_devices(user_id,id) on delete cascade
);
alter table private.device_security_events enable row level security;
revoke all on private.device_security_events from public,anon,authenticated;
grant insert on private.device_security_events to service_role;
grant usage on sequence private.device_security_events_id_seq to service_role;
create index device_security_events_user_idx on private.device_security_events(user_id,occurred_at desc);
create function private.admit_device_session(p_user uuid,p_session uuid,p_digest text,p_label text)
returns text language plpgsql security invoker set search_path='' as $$
declare
 profile_role text; device uuid; existing private.device_sessions%rowtype;
 device_limit integer; session_limit integer; device_count integer; session_count integer; cooldown integer;
begin
 if p_user is null or p_session is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
 or p_label is null or length(trim(p_label)) not between 1 and 120 then return 'invalid'; end if;
 select role::text into profile_role from public.profiles where id=p_user and status='active' for update;
 if not found then return 'inactive'; end if;
 if not exists(select 1 from auth.sessions where id=p_session and user_id=p_user) then return 'invalid_session'; end if;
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
 where ds.user_id=p_user and ds.revoked_at is null;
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
revoke all on function private.admit_device_session(uuid,uuid,text,text) from public,anon,authenticated;
create function private.revoke_registered_device(p_user uuid,p_device uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.profiles where id=p_user for update;
 if not found then return false; end if;
 update private.registered_devices set revoked_at=now() where id=p_device and user_id=p_user and revoked_at is null;
 if not found then return false; end if;
 update private.device_sessions set revoked_at=now() where user_id=p_user and device_id=p_device and revoked_at is null;
 insert into private.device_security_events(user_id,device_id,event_type) values(p_user,p_device,'device_removed');
 return true;
end;$$;
revoke all on function private.revoke_registered_device(uuid,uuid) from public,anon,authenticated;
-- Registry revocation is not provider logout. Protected routes and RLS must independently enforce admission.
-- Trusted caller must derive user/session from verified identity and enforce staff MFA.
commit;

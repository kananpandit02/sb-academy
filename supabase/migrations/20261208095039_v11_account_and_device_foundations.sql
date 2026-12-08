-- V1.1 candidate migration; do not deploy independently.
-- Existing profiles.role remains authoritative until all authorization paths are migrated.

create table public.account_role_memberships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.account_role not null,
  granted_at timestamptz not null default now(),
  granted_by uuid references public.profiles(id) on delete set null,
  primary key (user_id, role)
);
alter table public.account_role_memberships enable row level security;
revoke all on public.account_role_memberships from public, anon, authenticated;
grant select on public.account_role_memberships to authenticated;
create policy memberships_read_self on public.account_role_memberships
  for select to authenticated using ((select auth.uid()) = user_id);
insert into public.account_role_memberships(user_id, role)
select id, role from public.profiles where role is not null;
-- No client-side writes or role grants. Existing authorization remains unchanged.
-- Before activation: integrate new-account provisioning, server-side session-scoped
-- role selection, MFA, revocation, auditing, RLS and route guards.
-- Initial additional privileged grants must be approved and applied separately
-- by an authorized operator at release, never by matching a public email in SQL.

-- Candidate SQL for isolated development verification. Not a live migration.

create table private.registered_devices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 credential_digest text not null check (credential_digest ~ '^[0-9a-f]{64}$'),
 display_label text not null check (length(display_label) between 1 and 120),
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 revoked_at timestamptz,
 unique(user_id,credential_digest),
 unique(user_id,id),
 check(revoked_at is null or revoked_at>=created_at)
);
create table private.device_sessions (
 session_id uuid primary key,
 user_id uuid not null,
 device_id uuid not null,
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 revoked_at timestamptz,
 foreign key(user_id,device_id) references private.registered_devices(user_id,id) on delete cascade,
 check(revoked_at is null or revoked_at>=created_at)
);
create index registered_devices_active_idx on private.registered_devices(user_id) where revoked_at is null;
create index device_sessions_active_idx on private.device_sessions(user_id) where revoked_at is null;
create table private.device_policy_settings (
 policy_group text primary key check(policy_group in ('free_student','premium_student','educator','admin','developer','super_admin')),
 registered_devices integer not null check(registered_devices between 1 and 100),
 simultaneous_sessions integer not null check(simultaneous_sessions between 1 and registered_devices)
);
insert into private.device_policy_settings values
 ('free_student',2,1),('premium_student',3,1),('educator',3,2),('admin',2,1),('developer',3,1),('super_admin',2,1);
alter table private.registered_devices enable row level security;
alter table private.device_sessions enable row level security;
alter table private.device_policy_settings enable row level security;
revoke all on private.registered_devices,private.device_sessions,private.device_policy_settings from public,anon,authenticated;
-- No public RPC or client write privileges yet.
-- Bind credentials to secure server-issued random cookies, not fingerprints.
-- Validate signed JWT session_id against auth.sessions and authenticated user.
-- Serialize admissions per account; check entitlement and current memberships.
-- Enforce revocation in every protected API/RLS path before enabling limits.
-- Do not assume registry revocation terminates a provider session.

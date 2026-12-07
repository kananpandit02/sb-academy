-- V1.1 candidate migration; do not deploy independently.
-- Existing profiles.role remains authoritative until all authorization paths are migrated.
begin;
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
commit;

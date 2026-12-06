-- Initial identity model. Apply to a disposable development project first.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create type public.account_role as enum ('student','educator','admin','developer','super_admin');
create type public.account_status as enum ('pending','active','rejected','suspended');
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check (char_length(display_name)<=100),
 locale text not null default 'en' check(locale in ('en','bn','hi')),
 role public.account_role not null default 'student',
 status public.account_status not null default 'pending',
 created_at timestamptz not null default now()
);
create index profiles_status_role_idx on public.profiles(status,role);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update(display_name,locale) on public.profiles to authenticated;
create policy profile_read_self on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy profile_update_self on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
-- Never derive privileged role or status from user-provided signup metadata.
create function private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id) values(new.id);
 return new;
end; $$;
revoke all on function private.create_profile() from public, anon, authenticated;
create trigger academy_auth_user_created after insert on auth.users for each row execute function private.create_profile();
-- Existing users, if any, are unapproved students.
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;
create table private.approval_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 target_id uuid not null,
 old_status public.account_status not null,
 new_status public.account_status not null,
 created_at timestamptz not null default now()
);
alter table private.approval_audit enable row level security;
revoke all on private.approval_audit from public, anon, authenticated;
-- Applicants explicitly request review by a chosen educator; no broad educator access.
create table public.registration_requests (
 student_id uuid primary key references public.profiles(id) on delete cascade,
 educator_id uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 check(student_id<>educator_id)
);
create index registration_educator_idx on public.registration_requests(educator_id);
alter table public.registration_requests enable row level security;
revoke all on public.registration_requests from anon,authenticated;
grant select on public.registration_requests to authenticated;
create policy registration_read_own on public.registration_requests for select to authenticated using(student_id=(select auth.uid()) or (educator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='educator' and p.status='active')));
-- Enrollment/registration creation is deliberately not exposed in this initial migration.
-- A later validated server workflow must check verified email, consent and educator eligibility.
create function public.review_registration(target uuid, decision public.account_status) returns void
language plpgsql security definer set search_path='' as $$
declare actor public.profiles%rowtype; applicant public.profiles%rowtype;
begin
 select * into actor from public.profiles where id=auth.uid() for share;
 if actor.id is null or actor.status<>'active' or actor.role<>'educator' then raise exception 'Not authorized' using errcode='42501'; end if;
 if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'MFA required' using errcode='42501'; end if;
 if decision is null or decision not in ('active','rejected') then raise exception 'Invalid decision'; end if;
 perform 1 from public.registration_requests where student_id=target and educator_id=actor.id for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into applicant from public.profiles where id=target for update;
 if applicant.id is null or applicant.role<>'student' or applicant.status<>'pending' then raise exception 'Invalid applicant'; end if;
 if not exists(select 1 from auth.users u where u.id=target and u.email_confirmed_at is not null) then raise exception 'Email verification required'; end if;
 update public.profiles set status=decision where id=target;
 insert into private.approval_audit(actor_id,target_id,old_status,new_status) values(actor.id,target,applicant.status,decision);
end; $$;
revoke all on function public.review_registration(uuid,public.account_status) from public,anon,authenticated;
-- Explicitly disabled until MFA and request workflow are tested and enabled in a later migration.
commit;

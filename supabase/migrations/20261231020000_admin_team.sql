-- Only additional admin workspaces can be delegated. Never edit the primary identity.
create table private.sb_team (
 member uuid primary key references public.profiles(id) on delete cascade,
 email text not null,
 state text not null check (state in ('invited','disabled')),
 changed_at timestamptz not null default now()
);
create table private.sb_team_events (
 id bigint generated always as identity primary key,
 actor uuid not null, member uuid not null, action text not null,
 happened_at timestamptz not null default now()
);
alter table private.sb_team enable row level security;
alter table private.sb_team_events enable row level security;
revoke all on private.sb_team,private.sb_team_events from public,anon,authenticated;

create function private.sb_admin_team(op text, target uuid, address text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 item private.sb_team%rowtype;
 email_now text;
 has_admin boolean;
begin
 if actor is null then raise insufficient_privilege; end if;
 if op='mine' then
  return to_jsonb(case
   when exists(select 1 from public.account_role_memberships where user_id=actor and role in ('admin','super_admin')) then 'member'
   when exists(select 1 from private.sb_team i join auth.users u on u.id=i.member
    where i.member=actor and i.state='invited' and i.email=lower(u.email)
     and i.changed_at>now()-interval '7 days') then 'invited'
   else 'none' end);
 end if;
 if op='accept' then
  target:=actor;
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists(
   select 1 from auth.sessions s where s.user_id=actor and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>now())
  ) then raise insufficient_privilege; end if;
 elsif op in ('list','invite','disable','enable','remove') then
  if not exists(select 1 from public.profiles p where p.id=actor
   and private.workspace_role(p.role)='super_admin' and private.sb_staff_session())
  then raise insufficient_privilege; end if;
  if op='list' then
   return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.display_name,'email',u.email,
    'status',case when m.user_id is not null then 'active'
       when i.email is distinct from lower(u.email) or (i.state='invited' and i.changed_at<=now()-interval '7 days') then 'expired'
       else i.state end) order by lower(u.email)),'[]'::jsonb)
    from public.profiles p join auth.users u on u.id=p.id
    left join private.sb_team i on i.member=p.id
    left join public.account_role_memberships m on m.user_id=p.id and m.role='admin'
    where p.id<>actor and (i.member is not null or m.user_id is not null)
     and p.role not in ('admin','super_admin')
     and not exists(select 1 from public.account_role_memberships z where z.user_id=p.id and z.role='super_admin'));
  end if;
  if op='invite' then
   select id into target from auth.users where lower(email)=lower(btrim(address)) and email_confirmed_at is not null;
  end if;
  if actor=target then raise insufficient_privilege; end if;
 else raise insufficient_privilege; end if;

 select lower(u.email) into email_now from public.profiles p join auth.users u on u.id=p.id
 where p.id=target and p.role not in ('admin','super_admin')
  and (op in ('remove','disable') or (p.status='active' and u.email_confirmed_at is not null))
 for update of p,u;
 if not found or exists(select 1 from public.account_role_memberships where user_id=target and role='super_admin')
 then raise exception 'Ineligible account'; end if;
 select * into item from private.sb_team where member=target for update;
 has_admin:=exists(select 1 from public.account_role_memberships where user_id=target and role='admin');
 if op='invite' and not has_admin and item.member is null and email_now=lower(btrim(address)) then
  insert into private.sb_team(member,email,state) values(target,email_now,'invited');
 elsif op='disable' and has_admin then
  delete from public.account_role_memberships where user_id=target and role='admin';
  insert into private.sb_team(member,email,state) values(target,email_now,'disabled');
 elsif op='remove' and (has_admin or item.member is not null) then
  delete from public.account_role_memberships where user_id=target and role='admin';
  delete from private.sb_team where member=target;
 elsif not has_admin and item.email=email_now and (
  (op='enable' and item.state='disabled') or
  (op='accept' and item.state='invited' and item.changed_at>now()-interval '7 days')) then
  insert into public.account_role_memberships(user_id,role,granted_by) values(target,'admin',actor);
  delete from private.sb_team where member=target;
 else raise exception 'Invalid team transition'; end if;
 insert into private.sb_team_events(actor,member,action) values(actor,target,op);
 return 'true'::jsonb;
end;
$$;

create function public.sb_admin_team(op text,target uuid default null,address text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select private.sb_admin_team(op,target,address)
$$;
revoke all on function private.sb_admin_team(text,uuid,text),public.sb_admin_team(text,uuid,text) from public,anon;
grant execute on function private.sb_admin_team(text,uuid,text),public.sb_admin_team(text,uuid,text) to authenticated;

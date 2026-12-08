grant select(id,role,status), update(id) on public.profiles to service_role;
grant select(user_id,role) on public.account_role_memberships to service_role;
revoke select on auth.sessions from service_role;
grant select(id,user_id,not_after) on auth.sessions to service_role;
-- Hosted projects may have this event-trigger helper. A fresh local stack does not.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;

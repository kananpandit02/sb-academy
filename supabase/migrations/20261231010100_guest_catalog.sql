-- Anonymous catalog reads must return before resolving the private staff helper.
create or replace function public.sb_v1_is_admin()
returns boolean language plpgsql stable security invoker set search_path = ''
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  return private.sb_staff_session();
end;
$$;

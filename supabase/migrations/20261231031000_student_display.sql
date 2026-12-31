-- Section visibility is presentation only. The existing admin-only RLS policy
-- still decides who can change these flags, and entitlements remain separate.
grant select on public.sb_v1_section_controls to authenticated;
grant update (enabled,updated_at) on public.sb_v1_section_controls to authenticated;

create function public.sb_student_display() returns jsonb
language sql stable security invoker set search_path='' as $$
  with history as (
    select submitted_at from public.sb_v1_attempts
    where student_id = (select auth.uid()) and status in ('submitted','in_progress')
    order by started_at desc limit 300
  ), days as (
    select distinct (submitted_at at time zone 'Asia/Kolkata')::date as day
    from history where submitted_at is not null
  ), numbered as (
    select day,row_number() over (order by day desc) as n from days
  )
  select jsonb_build_object(
    'hidden',coalesce((select jsonb_agg(section_key) from public.sb_v1_section_controls where not enabled),'[]'::jsonb),
    'support_email',(select support_email from public.sb_v1_app_config where id=1),
    'support_whatsapp',(select support_whatsapp from public.sb_v1_app_config where id=1),
    'streak',(select count(*) from numbered where (now() at time zone 'Asia/Kolkata')::date-day=n-1)
  )
$$;
revoke execute on function public.sb_student_display() from public,anon;
grant execute on function public.sb_student_display() to authenticated;

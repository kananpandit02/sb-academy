-- SΣB Academy v1.0 — Click Analytics & Section Visibility Controls
-- Used by both Web App and Android App, managed from the unified Admin Control Center.

create table if not exists public.sb_v1_click_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null check (char_length(event_key) between 1 and 80),
  platform text not null default 'web' check (platform in ('web', 'android')),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sb_v1_clicks_created
  on public.sb_v1_click_events(created_at desc);

create index if not exists idx_sb_v1_clicks_key_platform
  on public.sb_v1_click_events(event_key, platform);

alter table public.sb_v1_click_events enable row level security;

create policy "clicks_admin_read"
  on public.sb_v1_click_events for select
  using (public.sb_v1_is_admin());

create policy "clicks_insert_any"
  on public.sb_v1_click_events for insert
  with check (user_id is null or user_id = auth.uid());

-- Safe lightweight RPC for Web & Android apps to record where students click.
create or replace function public.sb_v1_track_click(
  p_event_key text,
  p_platform text default 'web'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := lower(trim(coalesce(p_event_key, '')));
  v_platform text := case when p_platform = 'android' then 'android' else 'web' end;
begin
  if v_key = '' or char_length(v_key) > 80 then
    return;
  end if;
  insert into public.sb_v1_click_events (event_key, platform, user_id)
  values (v_key, v_platform, auth.uid());
end;
$$;

grant execute on function public.sb_v1_track_click(text, text) to anon, authenticated;

-- Admin-only summary RPC: returns click counts per event_key split by web / android.
create or replace function public.sb_v1_click_summary(p_days integer default 7)
returns table (
  event_key text,
  total_clicks bigint,
  web_clicks bigint,
  android_clicks bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.event_key,
    count(*) as total_clicks,
    count(*) filter (where c.platform = 'web') as web_clicks,
    count(*) filter (where c.platform = 'android') as android_clicks
  from public.sb_v1_click_events c
  where public.sb_v1_is_admin()
    and c.created_at >= now() - make_interval(days => greatest(1, least(p_days, 90)))
  group by c.event_key
  order by total_clicks desc;
$$;

grant execute on function public.sb_v1_click_summary(integer) to authenticated;

-- Section Visibility Toggles (turn Web & Android App sections ON/OFF in 1 click).
create table if not exists public.sb_v1_section_controls (
  section_key text primary key,
  label text not null,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.sb_v1_section_controls enable row level security;

create policy "section_controls_public_read"
  on public.sb_v1_section_controls for select
  using (true);

create policy "section_controls_admin_manage"
  on public.sb_v1_section_controls for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

insert into public.sb_v1_section_controls (section_key, label, enabled, sort_order) values
  ('free_tests', 'Free Test Series', true, 1),
  ('paid_series', 'Paid Test Series', true, 2),
  ('announcements_banner', 'Announcements Banner', true, 3),
  ('leaderboard', 'Test Leaderboard', true, 4),
  ('daily_streak', 'Daily Streak Card', true, 5),
  ('support_faq', 'Help & Support / FAQ', true, 6)
on conflict (section_key) do nothing;

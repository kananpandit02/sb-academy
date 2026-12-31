-- New library only. No changes to accounts, purchases or app configuration.
create table public.sb_video_library (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (length(btrim(title)) between 1 and 200),
  placements jsonb not null default '[]' check (jsonb_typeof(placements)='array' and jsonb_array_length(placements)<=30),
  status text not null default 'pending' check (status in ('pending','published','hidden','removed')),
  position integer not null default 0 check (position>=0),
  publish_at timestamptz not null default now(),
  package_ids uuid[] not null default '{}' check (cardinality(package_ids)<=100),
  created_at timestamptz not null default now(),
  check (status <> 'published' or jsonb_array_length(placements)>0)
);
create index sb_video_access on public.sb_video_library using gin(package_ids);
create index sb_video_release on public.sb_video_library(publish_at) where status='published';
create table public.sb_video_sync (
  id boolean primary key default true check(id),
  enabled boolean not null default false
);
insert into public.sb_video_sync default values;
alter table public.sb_video_library enable row level security;
alter table public.sb_video_sync enable row level security;
revoke all on public.sb_video_library,public.sb_video_sync from public,anon,authenticated;
grant select,insert,update on public.sb_video_library to authenticated;
grant select,update on public.sb_video_sync to authenticated;
create policy video_admin on public.sb_video_library for all to authenticated
  using ((select public.sb_v1_is_admin())) with check ((select public.sb_v1_is_admin()));
create policy video_sync_admin on public.sb_video_sync for all to authenticated
  using ((select public.sb_v1_is_admin())) with check ((select public.sb_v1_is_admin()));
-- Terms apply to video viewing only. No existing entitlement is edited.
create table public.sb_video_terms (
  series_id uuid not null references public.sb_v1_test_series(id) on delete cascade,
  days integer not null check(days in (0,30,90,365)),
  starts_at timestamptz not null default now(),
  primary key(series_id,starts_at)
);
create table public.sb_video_extensions (
  student_id uuid not null,
  series_id uuid not null,
  until_at timestamptz not null,
  primary key(student_id,series_id),
  foreign key(student_id,series_id) references public.sb_v1_student_entitlements(student_id,series_id) on delete cascade
);
alter table public.sb_video_terms enable row level security;
alter table public.sb_video_extensions enable row level security;
revoke all on public.sb_video_terms,public.sb_video_extensions from public,anon,authenticated;
grant select on public.sb_video_terms to authenticated;
grant insert(series_id,days) on public.sb_video_terms to authenticated;
grant select,insert,update on public.sb_video_extensions to authenticated;
create policy terms_admin on public.sb_video_terms for all to authenticated
  using ((select public.sb_v1_is_admin())) with check ((select public.sb_v1_is_admin()));
create policy terms_read on public.sb_video_terms for select to authenticated using (true);
create policy extension_admin on public.sb_video_extensions for all to authenticated
  using ((select public.sb_v1_is_admin())) with check ((select public.sb_v1_is_admin()));
create policy extension_read on public.sb_video_extensions for select to authenticated
  using (student_id=(select auth.uid()));
create function private.sb_keep_video_extension() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.until_at < old.until_at then raise exception 'An extension cannot shorten video access'; end if;
  return new;
end $$;
create trigger keep_video_extension before update on public.sb_video_extensions
  for each row execute function private.sb_keep_video_extension();

create function public.sb_my_video_packages()
returns table(package_id uuid, expires_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select e.series_id,case when t.days>0 and e.granted_at>=t.starts_at
    then greatest(e.granted_at+make_interval(days=>t.days),x.until_at) end
  from public.sb_v1_student_entitlements e
  left join lateral (
    select days,starts_at from public.sb_video_terms where series_id=e.series_id and starts_at<=e.granted_at
    order by starts_at desc limit 1
  ) t on true
  left join public.sb_video_extensions x on x.series_id=e.series_id and x.student_id=e.student_id
  where e.student_id=(select auth.uid()) and e.is_active and (select private.sb_v1_allowed())
$$;
revoke execute on function public.sb_my_video_packages() from public,anon;
grant execute on function public.sb_my_video_packages() to authenticated;
create policy video_student on public.sb_video_library for select to authenticated using (
  (select private.sb_v1_allowed()) and status='published' and publish_at<=now()
  and (cardinality(package_ids)=0 or package_ids && array(
    select package_id from public.sb_my_video_packages() where expires_at is null or expires_at>now()
  ))
);
create function public.sb_student_videos() returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',video_id,'title',title,'placements',placements,'packages',package_ids)
   order by position,title,video_id),'[]'::jsonb)
 from public.sb_video_library where status='published' and publish_at<=now()
$$;
revoke execute on function public.sb_student_videos() from public,anon;
grant execute on function public.sb_student_videos() to authenticated;

-- Expose counts and terms for the purchase screen without exposing locked IDs or links.
create function private.sb_video_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'count',v.total,'days',coalesce(t.days,0))),'[]'::jsonb)
  from public.sb_v1_test_series s
  cross join lateral (select count(*) total from public.sb_video_library
    where status='published' and publish_at<=now() and package_ids @> array[s.id]) v
  left join lateral (select days from public.sb_video_terms where series_id=s.id
    order by starts_at desc limit 1) t on true
  where s.is_published and s.access_type='paid' and v.total>0 and (select private.sb_v1_allowed())
$$;
create function public.sb_video_home() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('videos',public.sb_student_videos(),'catalog',private.sb_video_catalog(),
    'access',coalesce((select jsonb_agg(p) from public.sb_my_video_packages() p),'[]'::jsonb))
$$;
revoke execute on function private.sb_video_catalog(),public.sb_video_home() from public,anon;
grant execute on function private.sb_video_catalog(),public.sb_video_home() to authenticated;

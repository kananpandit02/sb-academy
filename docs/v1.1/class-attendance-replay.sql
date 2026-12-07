-- Candidate only; depends on live-class-session-controls.sql.
begin;
create table private.class_join_requests(
 class_id uuid not null references public.live_classes(id),
 student_id uuid not null references public.profiles(id),
 first_requested_at timestamptz not null default now(),
 primary key(class_id,student_id)
);
create table private.class_attendance(
 class_id uuid not null references public.live_classes(id),
 student_id uuid not null references public.profiles(id),
 status text not null check(status in ('present','absent','excused')),
 recorded_by uuid not null references public.profiles(id),
 recorded_at timestamptz not null default now(),
 primary key(class_id,student_id)
);
create table private.class_recordings(
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.live_classes(id),
 title text not null check(char_length(trim(title)) between 1 and 200),
 object_path text not null unique check(object_path=class_id::text||'/'||id::text||'.mp4'),
 created_by uuid not null references public.profiles(id),
 published_at timestamptz,
 revoked_at timestamptz
);
alter table private.class_join_requests enable row level security;
alter table private.class_attendance enable row level security;
alter table private.class_recordings enable row level security;
revoke all on private.class_join_requests,private.class_attendance,private.class_recordings from public,anon,authenticated;
create function public.request_live_class_join(p_class uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype;
begin
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.role='student' and p.status='active' and u.email_confirmed_at is not null for share of p;
 if actor is null then return null;end if;
 select l.* into v from public.live_classes l join public.enrollments e on e.batch_id=l.batch_id
 where l.id=p_class and e.student_id=actor and e.status='approved' for share of l,e;
 if not found or v.cancelled_at is not null or v.actual_started_at is null or v.actual_ended_at is not null or clock_timestamp()>=v.ends_at then return null;end if;
 insert into private.class_join_requests(class_id,student_id) values(p_class,actor) on conflict do nothing;
 return v.meet_url;
end $$;
revoke all on function public.request_live_class_join(uuid) from public,anon,authenticated;
-- A join request is not attendance. No verified attendance is inferred.
-- Recording metadata only: no bucket, upload, playback or publication grants.
-- Before enabling: review direct meet_url column exposure, paid entitlements,
-- device checks, attendance audit and recording consent/storage policies.
commit;

-- Candidate only. Apply together with the cancellation-aware list and agenda.

alter table public.live_classes add column cancelled_at timestamptz;
alter table public.live_classes add column revision integer not null default 0;
create table private.live_class_changes (
 id bigint generated always as identity primary key,
 class_id uuid not null references public.live_classes(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('reschedule','cancel')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.live_class_changes enable row level security;
revoke all on private.live_class_changes from public,anon,authenticated;
create function public.manage_live_class(p_id uuid,p_revision integer,p_action text,p_start timestamptz default null,p_end timestamptz default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_id and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into v from public.live_classes where id=p_id for update;
 if not found or v.cancelled_at is not null or v.starts_at<=clock_timestamp() then return 'unavailable';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 if p_action='reschedule' then
 if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_start<=clock_timestamp() or p_end<=p_start or p_end>p_start+interval '8 hours' then return 'invalid';end if;
 if exists(select 1 from public.live_classes l where l.batch_id=v.batch_id and l.id<>v.id and l.cancelled_at is null and l.starts_at<p_end and l.ends_at>p_start) then return 'overlap';end if;
 update public.live_classes set starts_at=p_start,ends_at=p_end,revision=revision+1 where id=p_id;
 elsif p_action='cancel' then
 update public.live_classes set cancelled_at=clock_timestamp(),revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.live_class_changes(class_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.manage_live_class(uuid,integer,text,timestamptz,timestamptz) from public,anon,authenticated;
-- Existing schedule_live_class currently counts cancelled slots as occupied.
-- Replace its overlap predicate to exclude cancelled_at before enabling cancellation.
-- No execution grant until all list/agenda and scheduling changes are tested.

-- Candidate; depends on live-class-lifecycle.sql.

create or replace function public.schedule_live_class(p_batch uuid,p_title text,p_start timestamptz,p_end timestamptz,p_meet text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_start is null or p_end is null
 or not isfinite(p_start) or not isfinite(p_end) or p_start<=now() or p_end<=p_start or p_end>p_start+interval '8 hours'
 or p_meet is null or p_meet !~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 then raise exception 'Invalid class' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if exists(select 1 from public.live_classes where batch_id=p_batch and cancelled_at is null and starts_at<p_end and ends_at>p_start) then raise exception 'Class overlaps' using errcode='22023'; end if;
 insert into public.live_classes(batch_id,title,starts_at,ends_at,meet_url) values(p_batch,trim(p_title),p_start,p_end,p_meet) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'live_class_create',resource);
 return resource;
end; $$;

-- Candidate only; depends on live-class-lifecycle.sql and scheduling compatibility.

alter table public.live_classes add column actual_started_at timestamptz;
alter table public.live_classes add column actual_ended_at timestamptz;
alter table public.live_classes add constraint live_class_actual_times check(actual_ended_at is null or (actual_started_at is not null and actual_ended_at>=actual_started_at));
alter table private.live_class_changes drop constraint live_class_changes_action_check;
alter table private.live_class_changes add constraint live_class_changes_action_check check(action in ('reschedule','cancel','start','end','extend'));
create function public.control_live_class(p_id uuid,p_revision integer,p_action text,p_minutes integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype; ts timestamptz; new_end timestamptz;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_id and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into v from public.live_classes where id=p_id for update;
 if not found or v.cancelled_at is not null or v.actual_ended_at is not null then return 'unavailable';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 ts:=clock_timestamp();
 if p_action='start' then
  if v.actual_started_at is not null or ts<v.starts_at or ts>=v.ends_at then return 'unavailable';end if;
  update public.live_classes set actual_started_at=ts,revision=revision+1 where id=p_id;
 elsif p_action='end' then
  if v.actual_started_at is null then return 'unavailable';end if;
  update public.live_classes set actual_ended_at=ts,revision=revision+1 where id=p_id;
 elsif p_action='extend' then
  if v.actual_started_at is null or ts>=v.ends_at or p_minutes is null or p_minutes not between 1 and 120 then return 'invalid';end if;
  new_end:=v.ends_at+make_interval(mins=>p_minutes);
  if new_end>v.starts_at+interval '8 hours' then return 'invalid';end if;
  if exists(select 1 from public.live_classes l where l.batch_id=v.batch_id and l.id<>v.id and l.cancelled_at is null and l.starts_at<new_end and l.ends_at>v.starts_at) then return 'overlap';end if;
  update public.live_classes set ends_at=new_end,revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.live_class_changes(class_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.control_live_class(uuid,integer,text,integer) from public,anon,authenticated;
-- No execute grant before isolated tests. Academy status only; no provider control.
-- Ended sessions retain scheduled slots; no early reuse until scheduling policy reviewed.

-- Candidate only; depends on live-class-session-controls.sql.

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

-- Candidate only. Depends on class-attendance-replay.sql.

create table private.class_attendance_events(
 id bigint generated always as identity primary key,
 class_id uuid not null references public.live_classes(id),
 student_id uuid not null references public.profiles(id),
 actor_id uuid not null references public.profiles(id),
 previous_status text,
 new_status text not null check(new_status in ('present','absent','excused')),
 created_at timestamptz not null default now()
);
alter table private.class_attendance_events enable row level security;
revoke all on private.class_attendance_events from public,anon,authenticated;
create function public.educator_class_attendance(p_class uuid,p_after uuid default null)
returns table(student_id uuid,display_name text,requested_at timestamptz,attendance_status text)
language plpgsql security definer set search_path='' as $$
declare actor uuid; bid uuid;
begin
 actor:=private.require_academic_educator();
 select l.batch_id into bid from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_class and ce.educator_id=actor and l.actual_started_at is not null and l.cancelled_at is null for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 return query select e.student_id,p.display_name::text,j.first_requested_at,a.status
 from public.enrollments e join public.profiles p on p.id=e.student_id
 left join private.class_join_requests j on j.class_id=p_class and j.student_id=e.student_id
 left join private.class_attendance a on a.class_id=p_class and a.student_id=e.student_id
 where e.batch_id=bid and e.status='approved' and e.created_at<=(select actual_started_at from public.live_classes where id=p_class)
 and p.role='student' and p.status='active' and (p_after is null or e.student_id>p_after)
 order by e.student_id limit 51;
end $$;
create function public.mark_class_attendance(p_class uuid,p_student uuid,p_status text,p_expected text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype; old_status text;
begin
 actor:=private.require_academic_educator();
 if p_status is null or p_status not in ('present','absent','excused') then return 'invalid';end if;
 select l.* into v from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_class and ce.educator_id=actor for update of l for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if v.actual_ended_at is null or v.cancelled_at is not null then return 'unavailable';end if;
 perform 1 from public.enrollments e join public.profiles p on p.id=e.student_id
 where e.batch_id=v.batch_id and e.student_id=p_student and e.status='approved' and e.created_at<=v.actual_started_at and p.role='student' and p.status='active' for share of e,p;
 if not found then return 'unavailable';end if;
 select status into old_status from private.class_attendance where class_id=p_class and student_id=p_student;
 if old_status is distinct from p_expected then return 'conflict';end if;
 if old_status=p_status then return 'updated';end if;
 insert into private.class_attendance(class_id,student_id,status,recorded_by) values(p_class,p_student,p_status,actor)
 on conflict(class_id,student_id) do update set status=excluded.status,recorded_by=excluded.recorded_by,recorded_at=clock_timestamp();
 insert into private.class_attendance_events(class_id,student_id,actor_id,previous_status,new_status) values(p_class,p_student,actor,old_status,p_status);
 return 'updated';
end $$;
revoke all on function public.educator_class_attendance(uuid,uuid),public.mark_class_attendance(uuid,uuid,text,text) from public,anon,authenticated;
-- Teacher-attested attendance only. Roster is based on current approved enrollment,
-- not a historical snapshot. Verify permissions and concurrent edits before grants.

-- Unapplied candidate. Depends on class-attendance-replay.sql.
-- Pilot standard upload limit 6 MiB; larger videos require resumable upload
-- and a separately approved storage budget. No client grants activated here.

alter table private.class_recordings add column consent_confirmed_at timestamptz;
alter table private.class_recordings add column ready_at timestamptz;
create table private.class_recording_events(
 id bigint generated always as identity primary key,
 recording_id uuid not null references private.class_recordings(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('reserve','publish','revoke')),
 created_at timestamptz not null default now()
);
alter table private.class_recording_events enable row level security;
revoke all on private.class_recording_events from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('class-recordings','class-recordings',false,6291456,array['video/mp4']);
create function private.recording_object_allowed(p_path text,p_upload boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from private.class_recordings r join public.live_classes l on l.id=r.class_id
 join public.profiles p on p.id=auth.uid()
 where r.object_path=p_path and r.revoked_at is null and r.consent_confirmed_at is not null
 and l.actual_ended_at is not null and l.cancelled_at is null and p.status='active'
 and ((p.role='educator' and auth.jwt()->>'aal'='aal2'
 and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=l.batch_id and ce.educator_id=p.id)
 and ((p_upload and r.created_by=p.id and r.ready_at is null and r.published_at is null) or (not p_upload and r.ready_at is not null)))
 or (not p_upload and p.role='student' and r.ready_at is not null and r.published_at is not null
 and exists(select 1 from public.enrollments e where e.batch_id=l.batch_id and e.student_id=p.id and e.status='approved')))
 )
$$;
revoke all on function private.recording_object_allowed(text,boolean) from public,anon,authenticated;
-- Policies are defined but function execute remains revoked until pilot activation.
create policy academy_recording_insert on storage.objects for insert to authenticated with check(
 bucket_id='class-recordings' and private.recording_object_allowed(name,true));
create policy academy_recording_select on storage.objects for select to authenticated using(
 bucket_id='class-recordings' and private.recording_object_allowed(name,false));
create function public.reserve_class_recording(p_class uuid,p_title text,p_consent boolean) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; rid uuid:=gen_random_uuid(); path text;
begin
 actor:=private.require_academic_educator();
 if p_consent is distinct from true or p_title is null or char_length(trim(p_title)) not between 1 and 200 then return null;end if;
 perform 1 from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id where l.id=p_class and ce.educator_id=actor and l.actual_ended_at is not null and l.cancelled_at is null for update of l for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if (select count(*) from private.class_recordings where class_id=p_class)>=10 then return null;end if;
 path:=p_class::text||'/'||rid::text||'.mp4';
 insert into private.class_recordings(id,class_id,title,object_path,created_by,consent_confirmed_at) values(rid,p_class,trim(p_title),path,actor,clock_timestamp());
 insert into private.class_recording_events(recording_id,actor_id,action) values(rid,actor,'reserve');
 return path;
end $$;
create function public.publish_class_recording(p_recording uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid; r private.class_recordings%rowtype;
begin
 actor:=private.require_academic_educator();
 select x.* into r from private.class_recordings x join public.live_classes l on l.id=x.class_id join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where x.id=p_recording and ce.educator_id=actor and l.actual_ended_at is not null and l.cancelled_at is null for update of x for share of ce;
 if not found or r.revoked_at is not null or r.consent_confirmed_at is null then return false;end if;
 if r.published_at is not null then return true;end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='class-recordings' and o.name=r.object_path and o.metadata->>'mimetype'='video/mp4') then return false;end if;
 update private.class_recordings set ready_at=clock_timestamp(),published_at=clock_timestamp() where id=r.id;
 insert into private.class_recording_events(recording_id,actor_id,action) values(r.id,actor,'publish');
 return true;
end $$;
create function public.revoke_class_recording(p_recording uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid; r private.class_recordings%rowtype;
begin
 actor:=private.require_academic_educator();
 select x.* into r from private.class_recordings x join public.live_classes l on l.id=x.class_id join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id where x.id=p_recording and ce.educator_id=actor for update of x for share of ce;
 if not found then return false;end if;
 if r.revoked_at is not null then return true;end if;
 update private.class_recordings set revoked_at=clock_timestamp() where id=r.id;
 insert into private.class_recording_events(recording_id,actor_id,action) values(r.id,actor,'revoke');
 return true;
end $$;
create function public.visible_class_recordings() returns table(id uuid,class_id uuid,title text,class_title text,published_at timestamptz,revoked_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.class_id,r.title,l.title,r.published_at,r.revoked_at
 from private.class_recordings r join public.live_classes l on l.id=r.class_id join public.profiles p on p.id=auth.uid()
 where p.status='active' and ((p.role='educator' and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=l.batch_id and ce.educator_id=p.id))
 or (p.role='student' and private.recording_object_allowed(r.object_path,false)))
 order by r.published_at desc nulls last,r.id limit 100
$$;
create function public.class_recording_playback_path(p_recording uuid) returns text
language sql stable security definer set search_path='' as $$
 select r.object_path from private.class_recordings r where r.id=p_recording and r.published_at is not null and private.recording_object_allowed(r.object_path,false)
$$;
revoke all on function public.reserve_class_recording(uuid,text,boolean),public.publish_class_recording(uuid),public.revoke_class_recording(uuid),public.visible_class_recordings(),public.class_recording_playback_path(uuid) from public,anon,authenticated;
-- Release gate: policy helper grants, cross-batch tests, provider file inspection,
-- historical consent evidence, quotas, abandoned upload cleanup and device/paid access checks.

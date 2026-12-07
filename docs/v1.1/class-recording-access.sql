-- Unapplied candidate. Depends on class-attendance-replay.sql.
-- Pilot standard upload limit 6 MiB; larger videos require resumable upload
-- and a separately approved storage budget. No client grants activated here.
begin;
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
commit;

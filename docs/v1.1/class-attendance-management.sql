-- Candidate only. Depends on class-attendance-replay.sql.
begin;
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
commit;

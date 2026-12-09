-- Class metadata remains under its existing RLS policies. Meeting URLs are
-- returned only through the applicable time, ownership and device checks.
revoke select on public.live_classes from public,anon,authenticated;
grant select(id,batch_id,title,starts_at,ends_at,created_at,cancelled_at,revision,actual_started_at,actual_ended_at)
 on public.live_classes to authenticated;

alter function public.manage_live_class(uuid,integer,text,timestamptz,timestamptz) set schema private;
alter function public.control_live_class(uuid,integer,text,integer) set schema private;
alter function public.request_live_class_join(uuid) set schema private;
alter function public.educator_class_attendance(uuid,uuid) set schema private;
alter function public.mark_class_attendance(uuid,uuid,text,text) set schema private;

create function public.manage_live_class(p_id uuid,p_revision integer,p_action text,p_start timestamptz default null,p_end timestamptz default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.manage_live_class(p_id,p_revision,p_action,p_start,p_end);
end $$;
create function public.control_live_class(p_id uuid,p_revision integer,p_action text,p_minutes integer default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.control_live_class(p_id,p_revision,p_action,p_minutes);
end $$;
create function public.request_live_class_join(p_class uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.request_live_class_join(p_class);
end $$;
create function public.educator_live_class_link(p_class uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 perform private.require_academic_educator();
 return (select meet_url from public.live_classes l where l.id=p_class and private.assessment_teacher(l.batch_id)
 and l.cancelled_at is null and l.actual_ended_at is null and l.ends_at>statement_timestamp());
end $$;
create function public.educator_class_attendance(p_class uuid,p_after uuid default null)
returns table(student_id uuid,display_name text,requested_at timestamptz,attendance_status text)
language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return query select * from private.educator_class_attendance(p_class,p_after);
end $$;
create function public.mark_class_attendance(p_class uuid,p_student uuid,p_status text,p_expected text default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.mark_class_attendance(p_class,p_student,p_status,p_expected);
end $$;
create function public.my_recent_class_attendance()
returns table(id uuid,title text,starts_at timestamptz,attendance_status text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and private.workspace_role(p.role)='student')
 then raise exception 'Not authorized' using errcode='42501';end if;
 return query select l.id,l.title,l.starts_at,a.status from private.class_attendance a
 join public.live_classes l on l.id=a.class_id where a.student_id=auth.uid() and l.actual_ended_at is not null
 order by l.starts_at desc,l.id limit 50;
end $$;
revoke all on function public.manage_live_class(uuid,integer,text,timestamptz,timestamptz),
 public.control_live_class(uuid,integer,text,integer),public.request_live_class_join(uuid),
 public.educator_live_class_link(uuid),public.educator_class_attendance(uuid,uuid),
 public.mark_class_attendance(uuid,uuid,text,text),public.my_recent_class_attendance()
 from public,anon,authenticated;
grant execute on function public.manage_live_class(uuid,integer,text,timestamptz,timestamptz),
 public.control_live_class(uuid,integer,text,integer),public.request_live_class_join(uuid),
 public.educator_live_class_link(uuid),public.educator_class_attendance(uuid,uuid),
 public.mark_class_attendance(uuid,uuid,text,text),public.my_recent_class_attendance()
 to authenticated;

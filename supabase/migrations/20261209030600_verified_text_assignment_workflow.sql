-- Keep existing assignment records and transition text grading to reviewed publication.
-- Secure the candidate routines at the public entry points.
alter function public.create_assignment_draft(uuid,text,text,timestamptz,integer) set schema private;
alter function public.manage_assignment(uuid,integer,text,text,text,timestamptz,integer) set schema private;
alter function public.assignment_grade_drafts(uuid,uuid) set schema private;
alter function public.save_assignment_grade_draft(uuid,uuid,integer,text,integer) set schema private;
alter function public.publish_assignment_grades(uuid,uuid[],integer[]) set schema private;
alter function public.read_assignment_result_notification(uuid) set schema private;

create function public.create_assignment_draft(p_batch uuid,p_title text,p_instructions text,p_due timestamptz,p_max integer)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.create_assignment_draft(p_batch,p_title,p_instructions,p_due,p_max);
end $$;
create function public.manage_assignment(p_id uuid,p_revision integer,p_action text,p_title text default null,
 p_instructions text default null,p_due timestamptz default null,p_max integer default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.manage_assignment(p_id,p_revision,p_action,p_title,p_instructions,p_due,p_max);
end $$;
create function public.assignment_grade_drafts(p_assignment uuid,p_after uuid default null)
returns table(student_id uuid,marks integer,feedback text,revision integer)
language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return query select * from private.assignment_grade_drafts(p_assignment,p_after);
end $$;
create function public.save_assignment_grade_draft(p_assignment uuid,p_student uuid,p_marks integer,p_feedback text,p_revision integer)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.save_assignment_grade_draft(p_assignment,p_student,p_marks,p_feedback,p_revision);
end $$;
create function public.publish_assignment_grades(p_assignment uuid,p_students uuid[],p_revisions integer[])
returns integer language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.publish_assignment_grades(p_assignment,p_students,p_revisions);
end $$;
create function public.read_assignment_result_notification(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.read_assignment_result_notification(p_id);
end $$;
revoke all on function public.create_assignment_draft(uuid,text,text,timestamptz,integer),
 public.manage_assignment(uuid,integer,text,text,text,timestamptz,integer),public.assignment_grade_drafts(uuid,uuid),
 public.save_assignment_grade_draft(uuid,uuid,integer,text,integer),public.publish_assignment_grades(uuid,uuid[],integer[]),
 public.read_assignment_result_notification(uuid),public.grade_assignment(uuid,uuid,integer,text)
 from public,anon,authenticated;
grant execute on function public.create_assignment_draft(uuid,text,text,timestamptz,integer),
 public.manage_assignment(uuid,integer,text,text,text,timestamptz,integer),public.assignment_grade_drafts(uuid,uuid),
 public.save_assignment_grade_draft(uuid,uuid,integer,text,integer),public.publish_assignment_grades(uuid,uuid[],integer[]),
 public.read_assignment_result_notification(uuid) to authenticated;

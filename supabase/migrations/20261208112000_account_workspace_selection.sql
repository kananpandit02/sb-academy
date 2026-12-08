-- Resolve the requested application workspace independently of the browser.
-- An explicit request never falls back to the primary role on denial.
create function private.requested_workspace_role()
returns public.account_role language sql stable security definer set search_path='' as $$
  select m.role
  from public.account_role_memberships m
  join public.profiles p on p.id=m.user_id and p.status='active'
  join auth.users u on u.id=m.user_id and u.email_confirmed_at is not null
  join auth.sessions s on s.user_id=m.user_id
    and s.id=case when auth.jwt()->>'session_id' ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
      then (auth.jwt()->>'session_id')::uuid end
    and (s.not_after is null or s.not_after>statement_timestamp())
  where m.user_id=auth.uid() and auth.jwt()->>'aal'='aal2'
    and m.role::text=nullif(current_setting('request.headers',true),'')::jsonb->>'x-sb-workspace'
$$;
revoke all on function private.requested_workspace_role() from public,anon,authenticated;
grant execute on function private.requested_workspace_role() to authenticated;

create function private.workspace_role(p_primary public.account_role)
returns public.account_role language sql stable security invoker set search_path='' as $$
  select case
    when nullif(current_setting('request.headers',true),'')::jsonb->>'x-sb-workspace' is null then p_primary
    else private.requested_workspace_role()
  end
$$;
revoke all on function private.workspace_role(public.account_role) from public,anon,authenticated;
grant execute on function private.workspace_role(public.account_role) to authenticated;

create function public.selected_account_workspace()
returns public.account_role language sql stable security invoker set search_path='' as $$
  select private.requested_workspace_role()
$$;
revoke all on function public.selected_account_workspace() from public,anon,authenticated;
grant execute on function public.selected_account_workspace() to authenticated;


create or replace function private.require_academic_educator() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 if coalesce(auth.jwt()->>'aal','') <> 'aal2' then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 select id into actor from public.profiles where id=auth.uid() and private.workspace_role(role)='educator' and status='active' for share;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 return actor;
end; $$;

create or replace function public.enroll_free_course(p_course uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; chosen uuid; existing_status public.enrollment_status;
begin
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active' and u.email_confirmed_at is not null for share of p;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 -- Serialize all enrollment decisions for a course, including duplicate checks and capacity selection.
 perform 1 from public.courses where id=p_course and status='published' and is_free for update;
 if not found then return 'unavailable'; end if;
 if exists(select 1 from public.enrollments e join public.batches b on b.id=e.batch_id where b.course_id=p_course and e.student_id=actor and e.status='approved') then return 'already_enrolled'; end if;
 if exists(select 1 from public.enrollments e join public.batches b on b.id=e.batch_id where b.course_id=p_course and e.student_id=actor) then return 'unavailable'; end if;
 select b.id into chosen from public.batches b where b.course_id=p_course
 and (b.capacity is null or (select count(*) from public.enrollments e where e.batch_id=b.id and e.status='approved')<b.capacity)
 order by b.created_at,b.id limit 1 for update of b;
 if chosen is null then return 'full'; end if;
 insert into public.enrollments(batch_id,student_id,status) values(chosen,actor,'approved');
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'student_enroll',chosen);
 return 'enrolled';
end; $$;

create or replace function public.submit_assignment(p_assignment uuid,p_answer text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz;
begin
 select id into actor from public.profiles where id=auth.uid() and private.workspace_role(role)='student' and status='active' for share;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_answer is null or char_length(trim(p_answer)) not between 1 and 20000 then raise exception 'Invalid answer' using errcode='22023'; end if;
 select a.due_at into deadline from public.assignments a join public.enrollments e on e.batch_id=a.batch_id where a.id=p_assignment and a.lifecycle='published' and e.student_id=actor and e.status='approved' for share of a,e;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if clock_timestamp()>=deadline then raise exception 'Deadline passed' using errcode='22023'; end if;
 insert into public.assignment_submissions(assignment_id,student_id,answer) values(p_assignment,actor,trim(p_answer)) on conflict do nothing;
 if not found then return false; end if;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_submit',p_assignment);
 return true;
end; $$;

create or replace function private.assessment_teacher(p_batch uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join public.course_educators ce on ce.educator_id=p.id join public.batches b on b.course_id=ce.course_id where p.id=auth.uid() and private.workspace_role(p.role)='educator' and p.status='active' and auth.jwt()->>'aal'='aal2' and b.id=p_batch)
$$;

create or replace function private.assessment_student(p_batch uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join public.enrollments e on e.student_id=p.id where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active' and e.batch_id=p_batch and e.status='approved')
$$;

create or replace function public.independent_free_series_catalog(p_after uuid default null)
returns table(id uuid,title text,description text,enrolled boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select s.id,s.title,s.description,exists(select 1 from public.test_series_enrollments e where e.series_id=s.id and e.student_id=auth.uid())
 from public.test_series s where s.lifecycle='published' and s.access_model='free'
 and exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free')
 and (p_after is null or s.id>p_after) order by s.id limit 51;
end $$;

create or replace function public.enroll_independent_free_series(p_series uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype;
begin
 select p.id into actor from public.profiles p where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active' for share;
 if actor is null then return 'unavailable';end if;
 select * into s from public.test_series where id=p_series and lifecycle='published' and access_model='free' for share;
 if not found then return 'unavailable';end if;
 if not exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free') then return 'unavailable';end if;
 insert into public.test_series_enrollments(series_id,student_id) values(s.id,actor) on conflict do nothing;
 return 'enrolled';
end $$;

create or replace function private.has_independent_free_test_access(p_assessment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assessments a join public.test_series s on s.id=a.series_id and s.batch_id=a.batch_id
 join public.test_series_enrollments e on e.series_id=s.id
 join public.profiles p on p.id=e.student_id
 where a.id=p_assessment and a.published and a.access_model='free' and s.lifecycle='published' and s.access_model='free'
 and p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active')
$$;

create or replace function private.can_access_advanced_free_exam(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.advanced_exams e
 where e.id=p_id and e.lifecycle='published' and e.access_model='free'
 and exists(select 1 from public.profiles p where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active')
 and (e.series_id is null or exists(select 1 from public.test_series s where s.id=e.series_id and s.batch_id=e.batch_id and s.lifecycle='published' and s.access_model='free'))
 and (private.assessment_student(e.batch_id) or exists(select 1 from public.test_series_enrollments n where n.series_id=e.series_id and n.student_id=auth.uid())))
$$;

create or replace function public.student_advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,title text,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,attempt_id uuid,deadline timestamptz,submitted_at timestamptz,server_now timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select e.id,e.title,e.opens_at,e.closes_at,e.duration_minutes,t.id,t.deadline,t.submitted_at,statement_timestamp()
 from private.advanced_exams e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 where private.can_access_advanced_free_exam(e.id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;

create or replace function private.guard_exam_start() returns trigger
language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
 if new.student_id is distinct from auth.uid() then raise exception 'Not authorized' using errcode='42501';end if;
 perform 1 from public.profiles p where p.id=new.student_id and private.workspace_role(p.role)='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 perform private.exam_auth_session();
 stamp:=clock_timestamp();
 if exists(select 1 from private.advanced_exam_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp)
 or exists(select 1 from public.assessment_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp) then
 raise exception 'Another examination is active' using errcode='55000';
 end if;
 return new;
end $$;

create or replace function public.reserve_assignment_attachment(p_assignment uuid,p_format text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assignments%rowtype; v public.assignment_attachments%rowtype; resource uuid:=gen_random_uuid(); path text;
begin
 select id into actor from public.profiles where id=auth.uid() and private.workspace_role(role)='student' and status='active' for share;
 if actor is null or p_format is null or p_format not in ('pdf','jpg','png') then return null;end if;
 select x.* into a from public.assignments x join public.enrollments e on e.batch_id=x.batch_id
 where x.id=p_assignment and x.lifecycle='published' and e.student_id=actor and e.status='approved' for share of x,e;
 if not found or a.due_at<=clock_timestamp() then return null;end if;
 if exists(select 1 from public.assignment_submissions s where s.assignment_id=p_assignment and s.student_id=actor) then return null;end if;
 path:=p_assignment::text||'/'||actor::text||'/'||resource::text||'.'||p_format;
 insert into public.assignment_attachments(id,assignment_id,student_id,file_format,object_path) values(resource,p_assignment,actor,p_format,path) on conflict(assignment_id,student_id) do nothing;
 select t.* into v from public.assignment_attachments t where t.assignment_id=p_assignment and t.student_id=actor;
 if v.file_format<>p_format or v.finalized_at is not null then return null;end if;
 return v.object_path;
end $$;

create or replace function public.submit_assignment_document(p_assignment uuid,p_path text,p_answer text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz; v public.assignment_attachments%rowtype; expected_mime text;
begin
 select id into actor from public.profiles where id=auth.uid() and private.workspace_role(role)='student' and status='active' for share;
 if actor is null or p_answer is null or char_length(p_answer)>20000 then return false;end if;
 select a.due_at into deadline from public.assignments a join public.enrollments e on e.batch_id=a.batch_id
 where a.id=p_assignment and a.lifecycle='published' and e.student_id=actor and e.status='approved' for share of a,e;
 if not found or deadline<=clock_timestamp() then return false;end if;
 select t.* into v from public.assignment_attachments t where t.assignment_id=p_assignment and t.student_id=actor and t.object_path=p_path for update;
 if not found then return false;end if;
 if v.finalized_at is not null then return true;end if;
 expected_mime:=case v.file_format when 'pdf' then 'application/pdf' when 'jpg' then 'image/jpeg' when 'png' then 'image/png' end;
 if not exists(select 1 from storage.objects o where o.bucket_id='assignment-answers' and o.name=v.object_path and o.metadata->>'mimetype'=expected_mime and case when o.metadata->>'size' ~ '^[0-9]{1,10}$' then (o.metadata->>'size')::bigint between 12 and 5242880 else false end) then return false;end if;
 insert into public.assignment_submissions(assignment_id,student_id,answer) values(p_assignment,actor,coalesce(nullif(trim(p_answer),''),'[Document submission]')) on conflict do nothing;
 if not found then return false;end if;
 update public.assignment_attachments set finalized_at=clock_timestamp() where id=v.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_submit',p_assignment);
 return true;
end $$;

create or replace function public.read_assignment_result_notification(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 select id into actor from public.profiles where id=auth.uid() and private.workspace_role(role)='student' and status='active' for share;
 if actor is null then return false;end if;
 update public.assignment_result_notifications n set read_at=coalesce(n.read_at,clock_timestamp())
 where n.id=p_id and n.student_id=actor and exists(
 select 1 from public.assignment_submissions s join public.assignments a on a.id=s.assignment_id join public.enrollments e on e.batch_id=a.batch_id
 where s.assignment_id=n.assignment_id and s.student_id=actor and s.graded_at is not null and e.student_id=actor and e.status='approved');
 return found;
end $$;

create or replace function public.request_live_class_join(p_class uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype;
begin
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active' and u.email_confirmed_at is not null for share of p;
 if actor is null then return null;end if;
 select l.* into v from public.live_classes l join public.enrollments e on e.batch_id=l.batch_id
 where l.id=p_class and e.student_id=actor and e.status='approved' for share of l,e;
 if not found or v.cancelled_at is not null or v.actual_started_at is null or v.actual_ended_at is not null or clock_timestamp()>=v.ends_at then return null;end if;
 insert into private.class_join_requests(class_id,student_id) values(p_class,actor) on conflict do nothing;
 return v.meet_url;
end $$;

create or replace function private.recording_object_allowed(p_path text,p_upload boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from private.class_recordings r join public.live_classes l on l.id=r.class_id
 join public.profiles p on p.id=auth.uid()
 where r.object_path=p_path and r.revoked_at is null and r.consent_confirmed_at is not null
 and l.actual_ended_at is not null and l.cancelled_at is null and p.status='active'
 and ((private.workspace_role(p.role)='educator' and auth.jwt()->>'aal'='aal2'
 and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=l.batch_id and ce.educator_id=p.id)
 and ((p_upload and r.created_by=p.id and r.ready_at is null and r.published_at is null) or (not p_upload and r.ready_at is not null)))
 or (not p_upload and private.workspace_role(p.role)='student' and r.ready_at is not null and r.published_at is not null
 and exists(select 1 from public.enrollments e where e.batch_id=l.batch_id and e.student_id=p.id and e.status='approved')))
 )
$$;

create or replace function public.visible_class_recordings() returns table(id uuid,class_id uuid,title text,class_title text,published_at timestamptz,revoked_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.class_id,r.title,l.title,r.published_at,r.revoked_at
 from private.class_recordings r join public.live_classes l on l.id=r.class_id join public.profiles p on p.id=auth.uid()
 where p.status='active' and ((private.workspace_role(p.role)='educator' and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=l.batch_id and ce.educator_id=p.id))
 or (private.workspace_role(p.role)='student' and private.recording_object_allowed(r.object_path,false)))
 order by r.published_at desc nulls last,r.id limit 100
$$;

create or replace function public.my_free_series_progress(p_after uuid default null)
returns table(id uuid,title text,total_tests bigint,submitted bigint,in_progress bigint,upcoming bigint,available bigint,missed bigint,graded bigint,earned bigint,maximum bigint)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not exists(select 1 from public.profiles p where p.id=actor and private.workspace_role(p.role)='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query
 with selected as (
 select s.id,s.title from public.test_series s join public.test_series_enrollments e on e.series_id=s.id and e.student_id=actor
 where s.lifecycle='published' and s.access_model='free' and (p_after is null or s.id>p_after) order by s.id limit 51
 ), tests as (
 select a.id,a.series_id,a.opens_at,a.closes_at,a.results_released_at,t.id as attempt_id,t.deadline,t.submitted_at,t.score
 from selected s join public.assessments a on a.series_id=s.id
 left join public.assessment_attempts t on t.assessment_id=a.id and t.student_id=actor
 where private.has_independent_free_test_access(a.id)
 )
 select s.id,s.title,count(t.id),
 count(t.id) filter(where t.submitted_at is not null),
 count(t.id) filter(where t.attempt_id is not null and t.submitted_at is null),
 count(t.id) filter(where t.attempt_id is null and now()<t.opens_at),
 count(t.id) filter(where t.attempt_id is null and now()>=t.opens_at and now()<t.closes_at),
 count(t.id) filter(where t.attempt_id is null and now()>=t.closes_at),
 count(t.id) filter(where t.submitted_at is not null and t.results_released_at is not null and t.score is not null),
 coalesce(sum(t.score) filter(where t.submitted_at is not null and t.results_released_at is not null and t.score is not null),0)::bigint,
 coalesce(sum(case when t.submitted_at is not null and t.results_released_at is not null and t.score is not null then (select sum(q.marks) from public.assessment_questions q where q.assessment_id=t.id) else 0 end),0)::bigint
 from selected s left join tests t on t.series_id=s.id group by s.id,s.title order by s.id;
end $$;

alter policy active_material_visibility on public.study_materials using(
 archived_at is null or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2')
);

alter policy announcement_read on public.batch_announcements using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=batch_announcements.batch_id and ce.educator_id=p.id))
 or (private.workspace_role(p.role)='student' and exists(select 1 from public.enrollments e where e.batch_id=batch_announcements.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);

alter policy assignment_attachment_read on public.assignment_attachments using(
 exists(select 1 from public.assignments a where a.id=assignment_id)
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and
 ((private.workspace_role(p.role)='student' and p.id=student_id) or (private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2' and finalized_at is not null)))
);

alter policy assignment_lifecycle_visibility on public.assignments using (
 lifecycle='published' or
 (lifecycle='archived' and private.has_own_assignment_submission(id)) or
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2')
);

alter policy assignment_read on public.assignments using(
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and (
 (private.workspace_role(p.role)='educator' and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=assignments.batch_id and ce.educator_id=p.id))
 or (private.workspace_role(p.role)='student' and exists(select 1 from public.enrollments e where e.batch_id=assignments.batch_id and e.student_id=p.id and e.status='approved')))));

alter policy assignment_result_inbox_own on public.assignment_result_notifications using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='student' and p.status='active')
 and exists(select 1 from public.assignment_submissions s where s.assignment_id=assignment_result_notifications.assignment_id and s.student_id=assignment_result_notifications.student_id and s.graded_at is not null)
);

alter policy certificate_owner_read on public.learning_certificates using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and private.workspace_role(p.role)='student'));

alter policy educator_assignment_read on public.course_educators using(educator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='educator' and p.status='active'));

alter policy enrollment_read_self on public.enrollments using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='student' and p.status='active'));

alter policy homepage_staff_history_read on public.homepage_versions using(
 (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and private.workspace_role(p.role) in ('admin','super_admin'))
);

alter policy live_class_read on public.live_classes using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=live_classes.batch_id and ce.educator_id=p.id))
 or (private.workspace_role(p.role)='student' and exists(select 1 from public.enrollments e where e.batch_id=live_classes.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);

alter policy material_read on public.study_materials using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (private.workspace_role(p.role)='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=study_materials.batch_id and ce.educator_id=p.id))
 or (ready and private.workspace_role(p.role)='student' and exists(select 1 from public.enrollments e where e.batch_id=study_materials.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);

alter policy registration_read_own on public.registration_requests using(student_id=(select auth.uid()) or (educator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='educator' and p.status='active')));

alter policy series_enrollment_own on public.test_series_enrollments using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='student' and p.status='active')
);

alter policy staff_mfa_batch on public.batches using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (private.workspace_role(p.role)='student' or coalesce((select auth.jwt())->>'aal','')='aal2'))
);

alter policy staff_mfa_course on public.courses using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (private.workspace_role(p.role)='student' or coalesce((select auth.jwt())->>'aal','')='aal2'))
);

alter policy student_details_read_self on public.student_details using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and private.workspace_role(p.role)='student' and p.status in ('active','pending')));

alter policy submission_read on public.assignment_submissions using(
 exists(select 1 from public.assignments a where a.id=assignment_submissions.assignment_id) and
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and ((private.workspace_role(p.role)='student' and p.id=assignment_submissions.student_id) or (private.workspace_role(p.role)='educator' and auth.jwt()->>'aal'='aal2'))));

create or replace function public.review_registration(target uuid, decision public.account_status) returns void
language plpgsql security definer set search_path='' as $$
declare actor public.profiles%rowtype; applicant public.profiles%rowtype;
begin
 select * into actor from public.profiles where id=auth.uid() for share;
 if actor.id is null or actor.status<>'active' or private.workspace_role(actor.role) is distinct from 'educator' then raise exception 'Not authorized' using errcode='42501'; end if;
 if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'MFA required' using errcode='42501'; end if;
 if decision is null or decision not in ('active','rejected') then raise exception 'Invalid decision'; end if;
 perform 1 from public.registration_requests where student_id=target and educator_id=actor.id for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into applicant from public.profiles where id=target for update;
 if applicant.id is null or applicant.role<>'student' or applicant.status<>'pending' then raise exception 'Invalid applicant'; end if;
 if not exists(select 1 from auth.users u where u.id=target and u.email_confirmed_at is not null) then raise exception 'Email verification required'; end if;
 update public.profiles set status=decision where id=target;
 insert into private.approval_audit(actor_id,target_id,old_status,new_status) values(actor.id,target,applicant.status,decision);
end; $$;

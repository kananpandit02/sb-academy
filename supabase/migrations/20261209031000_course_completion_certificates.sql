-- Criteria belong to a draft course. Official batch results identify the
-- scheduled resources that satisfy those published criteria.
create table private.course_certificate_criteria(
 course_id uuid primary key references public.courses(id),
 activities text[] not null check(cardinality(activities)<=30),
 attendance_percent integer default 75 check(attendance_percent between 1 and 100),
 final_percent integer default 60 check(final_percent between 1 and 100),
 revision integer not null default 1,
 educator_id uuid not null references public.profiles(id)
);
create table private.course_certificate_releases(
 batch_id uuid primary key references public.batches(id),
 assignment_ids uuid[] not null,
 class_ids uuid[] not null,
 final_exam uuid,
 final_kind text check(final_kind in ('advanced','standard')),
 published_by uuid not null references public.profiles(id),
 published_at timestamptz not null default clock_timestamp(),
 check((final_exam is null)=(final_kind is null))
);
create table private.course_activity_completions(
 batch_id uuid not null references public.batches(id),
 student_id uuid not null references public.profiles(id),
 activity_no integer not null check(activity_no between 1 and 30),
 verified_by uuid not null references public.profiles(id),
 completed_at timestamptz not null default clock_timestamp(),
 primary key(batch_id,student_id,activity_no)
);
alter table public.learning_certificates
 add column completion_date date,
 add column issuer_name text,
 add column issuer_role text check(issuer_role in ('educator','super_admin')),
 add column replaces_id uuid unique references public.learning_certificates(id);
create table private.course_certificate_audit(
 id bigint generated always as identity primary key,
 certificate_id uuid not null references public.learning_certificates(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('issue','revoke','reissue')),
 reason text,
 occurred_at timestamptz not null default clock_timestamp()
);
alter table private.course_certificate_criteria enable row level security;
alter table private.course_certificate_releases enable row level security;
alter table private.course_activity_completions enable row level security;
alter table private.course_certificate_audit enable row level security;
revoke all on private.course_certificate_criteria,private.course_certificate_releases,
 private.course_activity_completions,private.course_certificate_audit from public,anon,authenticated;

create function public.save_course_certificate_criteria(
 p_course uuid,p_activities text[],p_attendance integer default 75,p_final integer default 60,p_expected integer default 0
) returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; prior integer; current_status public.course_status;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 select c.status into current_status from public.courses c join public.course_educators ce on ce.course_id=c.id
 where c.id=p_course and ce.educator_id=actor for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if current_status<>'draft' then return 'locked';end if;
 if p_activities is null or cardinality(p_activities)>30
 or exists(select 1 from unnest(p_activities) a where a is null or char_length(trim(a)) not between 1 and 200)
 or (select count(distinct lower(trim(a))) from unnest(p_activities) a)<>cardinality(p_activities)
 or (p_attendance is not null and p_attendance not between 1 and 100)
 or (p_final is not null and p_final not between 1 and 100) then return 'invalid';end if;
 prior:=coalesce((select revision from private.course_certificate_criteria where course_id=p_course),0);
 if prior is distinct from p_expected then return 'conflict';end if;
 insert into private.course_certificate_criteria(course_id,activities,attendance_percent,final_percent,educator_id)
 values(p_course,array(select trim(a) from unnest(p_activities) a),p_attendance,p_final,actor)
 on conflict(course_id) do update set activities=excluded.activities,attendance_percent=excluded.attendance_percent,
 final_percent=excluded.final_percent,educator_id=excluded.educator_id,revision=course_certificate_criteria.revision+1;
 return 'updated';
end $$;

create function public.educator_course_certificate_criteria(p_course uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; result jsonb;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if not exists(select 1 from public.course_educators where course_id=p_course and educator_id=actor)
 then raise exception 'Not authorized' using errcode='42501';end if;
 select jsonb_build_object('activities',activities,'attendance',attendance_percent,'final',final_percent,'revision',revision)
 into result from private.course_certificate_criteria where course_id=p_course;
 return coalesce(result,'{"activities":[],"attendance":75,"final":60,"revision":0}'::jsonb);
end $$;

create function public.educator_certificate_batch(p_batch uuid,p_after uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c private.course_certificate_criteria%rowtype;
begin
 perform private.exam_auth_session();
 if not private.assessment_teacher(p_batch) then raise exception 'Not authorized' using errcode='42501';end if;
 select cc.* into c from private.course_certificate_criteria cc
 join public.batches b on b.course_id=cc.course_id join public.courses course on course.id=b.course_id
 where b.id=p_batch and course.status='published';
 if not found then return null;end if;
 return jsonb_build_object(
  'activities',c.activities,'attendance',c.attendance_percent,'final',c.final_percent,
  'released',exists(select 1 from private.course_certificate_releases where batch_id=p_batch),
  'assignments',coalesce((select jsonb_agg(a order by a.title,a.id) from
   (select id,title from public.assignments where batch_id=p_batch
    and (lifecycle='archived' or (lifecycle='published' and due_at<=statement_timestamp())) order by title,id limit 100) a),'[]'::jsonb),
  'classes',coalesce((select jsonb_agg(l order by l.title,l.id) from
   (select id,title from public.live_classes where batch_id=p_batch and actual_ended_at is not null
    and cancelled_at is null order by title,id limit 100) l),'[]'::jsonb),
  'exams',coalesce((select jsonb_agg(e order by e.title,e.id) from (
   select id,title,'advanced'::text as kind from private.advanced_exams where batch_id=p_batch and results_released_at is not null
   union all select id,title,'standard' from public.assessments where batch_id=p_batch and results_released_at is not null
   order by title,id limit 100) e),'[]'::jsonb),
  'students',coalesce((select jsonb_agg(s order by s.id) from (
   select p.id,p.display_name as name,array(select activity_no from private.course_activity_completions v
    where v.batch_id=p_batch and v.student_id=p.id order by activity_no) as completed
   from public.enrollments n join public.profiles p on p.id=n.student_id
   where n.batch_id=p_batch and n.status='approved' and p.status='active'
   and (p_after is null or p.id>p_after) order by p.id limit 51) s),'[]'::jsonb)
 );
end $$;

create function public.record_course_activity_completion(p_batch uuid,p_student uuid,p_activity integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if not private.assessment_teacher(p_batch) then raise exception 'Not authorized' using errcode='42501';end if;
 if not exists(select 1 from public.enrollments n join public.profiles p on p.id=n.student_id
 join public.batches b on b.id=n.batch_id join private.course_certificate_criteria c on c.course_id=b.course_id
 join public.courses course on course.id=b.course_id
 where n.batch_id=p_batch and n.student_id=p_student and n.status='approved' and p.status='active'
 and course.status='published' and p_activity between 1 and cardinality(c.activities)) then return false;end if;
 insert into private.course_activity_completions(batch_id,student_id,activity_no,verified_by)
 values(p_batch,p_student,p_activity,actor) on conflict do nothing;
 perform private.issue_course_certificate(p_batch,p_student);
 return true;
end $$;

-- Official evidence only. NULL means at least one published requirement is unmet.
create function private.course_certificate_completion(p_batch uuid,p_student uuid) returns date
language plpgsql stable set search_path='' as $$
declare c private.course_certificate_criteria%rowtype; r private.course_certificate_releases%rowtype;
 required_classes integer; present_count integer; mark numeric; maximum numeric; completed timestamptz;
begin
 select * into r from private.course_certificate_releases where batch_id=p_batch;
 if not found then return null;end if;
 select cr.* into c from private.course_certificate_criteria cr join public.batches b on b.course_id=cr.course_id where b.id=p_batch;
 if not found then return null;end if;
 if not exists(select 1 from public.enrollments e join public.profiles p on p.id=e.student_id
 join auth.users u on u.id=p.id and u.email_confirmed_at is not null
 where e.batch_id=p_batch and e.student_id=p_student and e.status='approved' and p.status='active'
 and (p.role='student' or exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role='student')))
 then return null;end if;
 if (select count(*) from private.course_activity_completions where batch_id=p_batch and student_id=p_student)
 <> cardinality(c.activities) then return null;end if;
 if exists(select 1 from unnest(r.assignment_ids) as required(id)
 where not exists(select 1 from public.assignment_submissions s where s.assignment_id=required.id
 and s.student_id=p_student and s.graded_at is not null and s.marks is not null)) then return null;end if;
 if c.attendance_percent is not null then
  required_classes:=cardinality(r.class_ids);
  select count(*) into present_count from private.class_attendance
  where class_id=any(r.class_ids) and student_id=p_student and status='present';
  if required_classes=0 or present_count*100<c.attendance_percent*required_classes then return null;end if;
 end if;
 if c.final_percent is not null then
  if r.final_kind='advanced' then
   select t.score,(select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id) into mark,maximum
   from private.advanced_exam_attempts t join private.advanced_exams e on e.id=t.exam_id
   where e.id=r.final_exam and e.batch_id=p_batch and e.results_released_at is not null
   and t.student_id=p_student and t.submitted_at is not null;
  else
   select t.score,(select sum(q.marks) from public.assessment_questions q where q.assessment_id=e.id) into mark,maximum
   from public.assessment_attempts t join public.assessments e on e.id=t.assessment_id
   where e.id=r.final_exam and e.batch_id=p_batch and e.results_released_at is not null
   and t.student_id=p_student and t.submitted_at is not null;
  end if;
  if mark is null or maximum is null or maximum<=0 or mark*100<c.final_percent*maximum then return null;end if;
 end if;
 select greatest(r.published_at,
  (select max(completed_at) from private.course_activity_completions where batch_id=p_batch and student_id=p_student),
  (select max(graded_at) from public.assignment_submissions where assignment_id=any(r.assignment_ids) and student_id=p_student),
  (select max(recorded_at) from private.class_attendance where class_id=any(r.class_ids) and student_id=p_student))
 into completed;
 return (completed at time zone 'Asia/Kolkata')::date;
end $$;

create function private.issue_course_certificate(p_batch uuid,p_student uuid) returns uuid
language plpgsql set search_path='' as $$
declare cid uuid; certificate uuid; finished date; issuer uuid; title text; recipient text; signer text; version integer;
begin
 select c.id,c.title,cc.revision,r.published_by into cid,title,version,issuer
 from public.batches b join public.courses c on c.id=b.course_id
 join private.course_certificate_criteria cc on cc.course_id=c.id
 join private.course_certificate_releases r on r.batch_id=b.id where b.id=p_batch;
 if not found then return null;end if;
 -- A revoked course certificate cannot be regenerated by automatic issuance.
 perform pg_advisory_xact_lock(hashtextextended('sb-certificate:'||p_student::text||':'||cid::text,0));
 select id into certificate from public.learning_certificates
 where student_id=p_student and course_id=cid order by issued_at desc,id desc limit 1;
 if found then return null;end if;
 perform 1 from public.enrollments e join public.profiles p on p.id=e.student_id
 where e.batch_id=p_batch and e.student_id=p_student and e.status='approved' and p.status='active'
 for share of e,p;
 if not found then return null;end if;
 finished:=private.course_certificate_completion(p_batch,p_student);
 if finished is null then return null;end if;
 select coalesce(nullif(trim(d.full_name),''),nullif(trim(p.display_name),'')) into recipient
 from public.profiles p left join public.student_details d on d.student_id=p.id where p.id=p_student;
 if recipient is null then return null;end if;
 select coalesce(nullif(trim(display_name),''),'SΣB Academy') into signer from public.profiles where id=issuer;
 insert into public.learning_certificates(student_id,course_id,recipient_name,resource_title,criteria_version,
  issued_by,completion_date,issuer_name,issuer_role)
 values(p_student,cid,recipient,title,'course-'||version,issuer,finished,signer,'educator')
 on conflict do nothing returning id into certificate;
 if certificate is not null then
  insert into private.course_certificate_audit(certificate_id,actor_id,action) values(certificate,issuer,'issue');
 end if;
 return certificate;
end $$;

create function public.publish_course_certificate_results(p_batch uuid,p_assignments uuid[],p_classes uuid[],
 p_final_exam uuid default null,p_final_kind text default null) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; c private.course_certificate_criteria%rowtype; student uuid;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 select cc.* into c from public.batches b join public.courses course on course.id=b.course_id
 join private.course_certificate_criteria cc on cc.course_id=course.id
 where b.id=p_batch and course.status='published' and private.assessment_teacher(b.id) for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if exists(select 1 from private.course_certificate_releases where batch_id=p_batch) then return 'locked';end if;
 if p_assignments is null or p_classes is null or cardinality(p_assignments)>100 or cardinality(p_classes)>100
 or (select count(distinct a) from unnest(p_assignments) a)<>cardinality(p_assignments)
 or (select count(distinct a) from unnest(p_classes) a)<>cardinality(p_classes)
 or (c.attendance_percent is not null)<>(cardinality(p_classes)>0)
 or (c.final_percent is null)<>(p_final_exam is null) or (p_final_exam is null)<>(p_final_kind is null)
 or (p_final_kind is not null and p_final_kind not in ('standard','advanced'))
 or (cardinality(c.activities)+cardinality(p_assignments)+cardinality(p_classes)=0 and p_final_exam is null)
 then return 'invalid';end if;
 if exists(select 1 from unnest(p_assignments) a where not exists(
 select 1 from public.assignments where id=a and batch_id=p_batch
 and (lifecycle='archived' or (lifecycle='published' and due_at<=statement_timestamp()))))
 or exists(select 1 from unnest(p_classes) a where not exists(
 select 1 from public.live_classes where id=a and batch_id=p_batch and cancelled_at is null and actual_ended_at is not null))
 or (p_final_kind='advanced' and not exists(select 1 from private.advanced_exams where id=p_final_exam and batch_id=p_batch and results_released_at is not null))
 or (p_final_kind='standard' and not exists(select 1 from public.assessments where id=p_final_exam and batch_id=p_batch and results_released_at is not null))
 then return 'invalid';end if;
 insert into private.course_certificate_releases(batch_id,assignment_ids,class_ids,final_exam,final_kind,published_by)
 values(p_batch,p_assignments,p_classes,p_final_exam,p_final_kind,actor);
 for student in select student_id from public.enrollments where batch_id=p_batch and status='approved' order by student_id loop
  perform private.issue_course_certificate(p_batch,student);
 end loop;
 return 'published';
end $$;

create function public.sync_my_course_certificates() returns integer
language plpgsql security definer set search_path='' as $$
declare batch uuid; n integer:=0;
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and private.workspace_role(p.role)='student')
 then raise exception 'Not authorized' using errcode='42501';end if;
 for batch in select e.batch_id from public.enrollments e join private.course_certificate_releases r on r.batch_id=e.batch_id
 where e.student_id=auth.uid() and e.status='approved' order by e.batch_id loop
  if private.issue_course_certificate(batch,auth.uid()) is not null then n:=n+1;end if;
 end loop;
 return n;
end $$;

-- Recheck on late evidence after the official release. Both event paths leave
-- certificate writes in the same transaction as the underlying evidence.
create function private.issue_on_course_certificate_evidence() returns trigger
language plpgsql security definer set search_path='' as $$
declare batch uuid;
begin
 if tg_table_name='assignment_submissions' then
  select batch_id into batch from public.assignments where id=new.assignment_id;
  if not exists(select 1 from private.course_certificate_releases r
   where r.batch_id=batch and new.assignment_id=any(r.assignment_ids)) then return new;end if;
 else
  select batch_id into batch from public.live_classes where id=new.class_id;
  if not exists(select 1 from private.course_certificate_releases r
   where r.batch_id=batch and new.class_id=any(r.class_ids)) then return new;end if;
 end if;
 perform private.issue_course_certificate(batch,new.student_id);
 return new;
end $$;
revoke all on function private.issue_on_course_certificate_evidence() from public,anon,authenticated;
create trigger issue_certificate_after_assignment_grade after update of graded_at on public.assignment_submissions
 for each row when (new.graded_at is not null and old.graded_at is distinct from new.graded_at)
 execute function private.issue_on_course_certificate_evidence();
create trigger issue_certificate_after_attendance after insert or update of status on private.class_attendance
 for each row when (new.status='present') execute function private.issue_on_course_certificate_evidence();

create function public.my_published_certificate_criteria() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and private.workspace_role(p.role)='student')
 then raise exception 'Not authorized' using errcode='42501';end if;
 return coalesce((select jsonb_agg(d order by d.title,d.id) from (
  select b.id,c.title,cc.activities,cc.attendance_percent,cc.final_percent,
   exists(select 1 from private.course_certificate_releases r where r.batch_id=b.id) as results_published
  from public.enrollments e join public.batches b on b.id=e.batch_id join public.courses c on c.id=b.course_id
  join private.course_certificate_criteria cc on cc.course_id=c.id
  where e.student_id=auth.uid() and e.status='approved' and c.status='published' order by c.title,b.id limit 50
 ) d),'[]'::jsonb);
end $$;

create function public.super_admin_course_certificates(p_student uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform private.require_ranking_reviewer();
 return coalesce((select jsonb_agg(entry order by entry.issued_at desc,entry.id) from
  (select id,resource_title,issued_at,revoked_at from public.learning_certificates
   where student_id=p_student and course_id is not null and completion_date is not null order by issued_at desc,id limit 50) entry),'[]'::jsonb);
end $$;

create function public.manage_course_certificate(p_certificate uuid,p_action text,p_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; c public.learning_certificates%rowtype; new_id uuid; signer text;
begin
 actor:=private.require_ranking_reviewer();
 if p_action is null or p_action not in ('revoke','reissue')
 or p_reason is null or char_length(trim(p_reason)) not between 10 and 1000 then return 'invalid';end if;
 select * into c from public.learning_certificates where id=p_certificate and course_id is not null and completion_date is not null;
 if not found then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('sb-certificate:'||c.student_id::text||':'||c.course_id::text,0));
 select * into c from public.learning_certificates where id=p_certificate for update;
 if p_action='revoke' then
  if c.revoked_at is not null then return 'conflict';end if;
  update public.learning_certificates set revoked_at=clock_timestamp() where id=c.id;
  insert into private.course_certificate_audit(certificate_id,actor_id,action,reason) values(c.id,actor,'revoke',trim(p_reason));
  return 'revoked';
 end if;
 if c.revoked_at is null or exists(select 1 from public.learning_certificates x
 where x.replaces_id=c.id or (x.student_id=c.student_id and x.course_id=c.course_id and x.revoked_at is null))
 then return 'conflict';end if;
 select coalesce(nullif(trim(display_name),''),'SΣB Academy') into signer from public.profiles where id=actor;
 insert into public.learning_certificates(student_id,course_id,recipient_name,resource_title,criteria_version,
  issued_by,completion_date,issuer_name,issuer_role,replaces_id)
 values(c.student_id,c.course_id,c.recipient_name,c.resource_title,c.criteria_version,actor,c.completion_date,signer,'super_admin',c.id)
 returning id into new_id;
 insert into private.course_certificate_audit(certificate_id,actor_id,action,reason) values(new_id,actor,'reissue',trim(p_reason));
 return 'reissued';
end $$;

revoke all on function private.course_certificate_completion(uuid,uuid),private.issue_course_certificate(uuid,uuid)
 from public,anon,authenticated;
revoke all on function public.save_course_certificate_criteria(uuid,text[],integer,integer,integer),
 public.educator_course_certificate_criteria(uuid),public.educator_certificate_batch(uuid,uuid),
 public.record_course_activity_completion(uuid,uuid,integer),public.publish_course_certificate_results(uuid,uuid[],uuid[],uuid,text),
 public.sync_my_course_certificates(),public.my_published_certificate_criteria(),public.super_admin_course_certificates(uuid),
 public.manage_course_certificate(uuid,text,text) from public,anon,authenticated;
grant execute on function public.save_course_certificate_criteria(uuid,text[],integer,integer,integer),
 public.educator_course_certificate_criteria(uuid),public.educator_certificate_batch(uuid,uuid),
 public.record_course_activity_completion(uuid,uuid,integer),public.publish_course_certificate_results(uuid,uuid[],uuid[],uuid,text),
 public.sync_my_course_certificates(),public.my_published_certificate_criteria(),public.super_admin_course_certificates(uuid),
 public.manage_course_certificate(uuid,text,text) to authenticated;

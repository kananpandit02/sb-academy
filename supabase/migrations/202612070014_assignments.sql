begin;
create table public.assignments(
 id uuid primary key default gen_random_uuid(), batch_id uuid not null references public.batches(id),
 title text not null check(char_length(title) between 1 and 200), instructions text not null check(char_length(instructions) between 1 and 10000),
 due_at timestamptz not null, max_marks integer not null check(max_marks between 1 and 1000),
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table public.assignment_submissions(
 assignment_id uuid not null references public.assignments(id), student_id uuid not null references public.profiles(id),
 answer text not null check(char_length(answer) between 1 and 20000), submitted_at timestamptz not null default now(),
 marks integer check(marks>=0), feedback text check(char_length(feedback)<=5000), graded_at timestamptz,
 primary key(assignment_id,student_id)
);
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
revoke all on public.assignments,public.assignment_submissions from public,anon,authenticated;
grant select on public.assignments,public.assignment_submissions to authenticated;
create policy assignment_read on public.assignments for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and (
 (p.role='educator' and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=assignments.batch_id and ce.educator_id=p.id))
 or (p.role='student' and exists(select 1 from public.enrollments e where e.batch_id=assignments.batch_id and e.student_id=p.id and e.status='approved')))));
create policy submission_read on public.assignment_submissions for select to authenticated using(
 exists(select 1 from public.assignments a where a.id=assignment_submissions.assignment_id) and
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and ((p.role='student' and p.id=assignment_submissions.student_id) or (p.role='educator' and auth.jwt()->>'aal'='aal2'))));
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create','material_upload','announcement_publish','assignment_create','assignment_submit','assignment_grade'));
create function public.create_assignment(p_batch uuid,p_title text,p_instructions text,p_due timestamptz,p_max integer) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_instructions is null or char_length(trim(p_instructions)) not between 1 and 10000 or p_due is null or p_due<=clock_timestamp() or p_max is null or p_max not between 1 and 1000 then raise exception 'Invalid assignment' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of b,c,ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 insert into public.assignments(batch_id,title,instructions,due_at,max_marks,created_by) values(p_batch,trim(p_title),trim(p_instructions),p_due,p_max,actor) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_create',resource);
 return resource;
end; $$;
create function public.submit_assignment(p_assignment uuid,p_answer text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_answer is null or char_length(trim(p_answer)) not between 1 and 20000 then raise exception 'Invalid answer' using errcode='22023'; end if;
 select a.due_at into deadline from public.assignments a join public.enrollments e on e.batch_id=a.batch_id where a.id=p_assignment and e.student_id=actor and e.status='approved' for share of a,e;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if clock_timestamp()>=deadline then raise exception 'Deadline passed' using errcode='22023'; end if;
 insert into public.assignment_submissions(assignment_id,student_id,answer) values(p_assignment,actor,trim(p_answer)) on conflict do nothing;
 if not found then return false; end if;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_submit',p_assignment);
 return true;
end; $$;
create function public.grade_assignment(p_assignment uuid,p_student uuid,p_marks integer,p_feedback text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid; maximum integer;
begin
 actor:=private.require_academic_educator();
 select a.max_marks into maximum from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id where a.id=p_assignment and ce.educator_id=actor for share of a,b,ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_marks is null or p_marks not between 0 and maximum or p_feedback is null or char_length(p_feedback)>5000 then raise exception 'Invalid grade' using errcode='22023'; end if;
 update public.assignment_submissions set marks=p_marks,feedback=trim(p_feedback),graded_at=now() where assignment_id=p_assignment and student_id=p_student;
 if not found then return false; end if;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_grade',p_assignment);
 return true;
end; $$;
revoke all on function public.create_assignment(uuid,text,text,timestamptz,integer),public.submit_assignment(uuid,text),public.grade_assignment(uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.create_assignment(uuid,text,text,timestamptz,integer),public.submit_assignment(uuid,text),public.grade_assignment(uuid,uuid,integer,text) to authenticated;
commit;

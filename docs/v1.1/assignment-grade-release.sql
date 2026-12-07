-- Candidate only; apply after assignment lifecycle and document candidates.
-- Keep unpublished marks outside the student-readable submissions table.
begin;
create table private.assignment_grade_drafts(
 assignment_id uuid not null,
 student_id uuid not null,
 marks integer not null check(marks between 0 and 1000),
 feedback text not null check(char_length(feedback)<=5000),
 revision integer not null default 1 check(revision>0),
 graded_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 primary key(assignment_id,student_id),
 foreign key(assignment_id,student_id) references public.assignment_submissions(assignment_id,student_id)
);
create table private.assignment_grade_events(
 id bigint generated always as identity primary key,
 assignment_id uuid not null references public.assignments(id),
 student_id uuid not null references public.profiles(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('draft_save','publish')),
 previous_values jsonb,
 created_at timestamptz not null default now()
);
alter table private.assignment_grade_drafts enable row level security;
alter table private.assignment_grade_events enable row level security;
revoke all on private.assignment_grade_drafts,private.assignment_grade_events from public,anon,authenticated;
create function public.save_assignment_grade_draft(p_assignment uuid,p_student uuid,p_marks integer,p_feedback text,p_revision integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; maximum integer; old private.assignment_grade_drafts%rowtype; s public.assignment_submissions%rowtype;
begin
 actor:=private.require_academic_educator();
 select a.max_marks into maximum from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where a.id=p_assignment and ce.educator_id=actor and a.lifecycle in ('published','archived') for share of a,b,ce;
 if not found then return 'unavailable';end if;
 if p_marks is null or p_marks not between 0 and maximum or p_feedback is null or char_length(p_feedback)>5000 or p_revision is null or p_revision<0 or p_revision>=2147483647 then return 'invalid';end if;
 select * into s from public.assignment_submissions where assignment_id=p_assignment and student_id=p_student for update;
 if not found or s.graded_at is not null then return 'unavailable';end if;
 select * into old from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=p_student for update;
 if coalesce(old.revision,0)<>p_revision then return 'conflict';end if;
 insert into private.assignment_grade_drafts(assignment_id,student_id,marks,feedback,graded_by)
 values(p_assignment,p_student,p_marks,trim(p_feedback),actor)
 on conflict(assignment_id,student_id) do update set marks=excluded.marks,feedback=excluded.feedback,graded_by=actor,revision=assignment_grade_drafts.revision+1,updated_at=clock_timestamp();
 insert into private.assignment_grade_events(assignment_id,student_id,actor_id,action,previous_values) values(p_assignment,p_student,actor,'draft_save',case when old.revision is null then null else to_jsonb(old) end);
 return 'updated';
end $$;
create function public.assignment_grade_drafts(p_assignment uuid,p_after uuid default null)
returns table(student_id uuid,marks integer,feedback text,revision integer)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 if not exists(select 1 from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id where a.id=p_assignment and ce.educator_id=actor) then raise exception 'Not authorized' using errcode='42501';end if;
 return query select d.student_id,d.marks,d.feedback,d.revision from private.assignment_grade_drafts d where d.assignment_id=p_assignment and (p_after is null or d.student_id>p_after) order by d.student_id limit 51;
end $$;
-- Publish only the explicitly reviewed revisions, atomically, at most 100 per batch.
create function public.publish_assignment_grades(p_assignment uuid,p_students uuid[],p_revisions integer[])
returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assignments%rowtype; n integer; i integer; d private.assignment_grade_drafts%rowtype; s public.assignment_submissions%rowtype;
begin
 actor:=private.require_academic_educator();
 n:=cardinality(p_students);
 if n is null or n not between 1 and 100 or cardinality(p_revisions) is distinct from n or array_ndims(p_students)<>1 or array_ndims(p_revisions)<>1 or array_lower(p_students,1)<>1 or array_lower(p_revisions,1)<>1 or array_position(p_students,null) is not null or array_position(p_revisions,null) is not null or (select count(distinct x) from unnest(p_students) x)<>n then raise exception 'Invalid selection' using errcode='22023';end if;
 select x.* into a from public.assignments x join public.batches b on b.id=x.batch_id join public.course_educators ce on ce.course_id=b.course_id where x.id=p_assignment and ce.educator_id=actor for update of x for share of b,ce;
 if not found or a.lifecycle not in ('published','archived') or (a.lifecycle='published' and a.due_at>clock_timestamp()) then raise exception 'Publication unavailable' using errcode='22023';end if;
 for i in 1..n loop
 select * into s from public.assignment_submissions where assignment_id=p_assignment and student_id=p_students[i] for update;
 if not found or s.graded_at is not null then raise exception 'Submission conflict' using errcode='40001';end if;
 select * into d from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=p_students[i] for update;
 if not found or d.revision<>p_revisions[i] or d.marks>a.max_marks then raise exception 'Grade conflict' using errcode='40001';end if;
 update public.assignment_submissions set marks=d.marks,feedback=d.feedback,graded_at=clock_timestamp() where assignment_id=p_assignment and student_id=d.student_id;
 insert into private.assignment_grade_events(assignment_id,student_id,actor_id,action,previous_values) values(p_assignment,d.student_id,actor,'publish',to_jsonb(d));
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_grade',p_assignment);
 delete from private.assignment_grade_drafts where assignment_id=p_assignment and student_id=d.student_id;
 end loop;
 return n;
end $$;
revoke all on function public.save_assignment_grade_draft(uuid,uuid,integer,text,integer),public.assignment_grade_drafts(uuid,uuid),public.publish_assignment_grades(uuid,uuid[],integer[]) from public,anon,authenticated;
-- At activation revoke legacy grade_assignment execute to prevent bypass.
-- Existing published grades remain unchanged; controlled corrections require a separate audited workflow.
-- No new execute grants until isolated tests and dashboard cutover.
commit;

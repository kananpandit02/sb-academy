-- Candidate only: apply after assignment-lifecycle.sql in isolated environment.
begin;
create function public.create_assignment_draft(p_batch uuid,p_title text,p_instructions text,p_due timestamptz,p_max integer) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_instructions is null or char_length(trim(p_instructions)) not between 1 and 10000 or p_due is null or p_due<=clock_timestamp() or p_max is null or p_max not between 1 and 1000 then raise exception 'Invalid assignment' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of b,c,ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 insert into public.assignments(batch_id,title,instructions,due_at,max_marks,created_by,lifecycle) values(p_batch,trim(p_title),trim(p_instructions),p_due,p_max,actor,'draft') returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assignment_create',resource);
 return resource;
end; $$;
create or replace function public.submit_assignment(p_assignment uuid,p_answer text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid; deadline timestamptz;
begin
 select id into actor from public.profiles where id=auth.uid() and role='student' and status='active' for share;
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
-- Draft creation is not callable until release grants and tests are approved.
revoke all on function public.create_assignment_draft(uuid,text,text,timestamptz,integer) from public,anon,authenticated;
-- Existing submit grant is preserved; assignment SHARE lock serializes against
-- lifecycle UPDATE lock, including archive, unpublish and deadline changes.
commit;

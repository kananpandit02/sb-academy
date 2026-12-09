-- Match the catalog and attempt trigger to the same selected student workspace.
-- Preserve the function grants, admission, eligibility, ownership and row locks.
create or replace function private.start_advanced_exam_internal(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare e private.advanced_exams%rowtype; actor uuid:=auth.uid(); aid uuid; stamp timestamptz;
begin
 if actor is null then raise exception 'Not authorized' using errcode='42501';end if;
 -- Serialize starts per student; later session migration must enforce one active exam across engines.
 perform 1 from public.profiles p where p.id=actor and private.workspace_role(p.role)='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into e from private.advanced_exams where id=p_id for share;
 if not found or not private.can_access_advanced_free_exam(p_id) then raise exception 'Not authorized' using errcode='42501';end if;
 select id into aid from private.advanced_exam_attempts where exam_id=p_id and student_id=actor;
 if found then return aid;end if;
 stamp:=clock_timestamp();
 if stamp<e.opens_at or stamp>=e.closes_at then raise exception 'Exam unavailable' using errcode='22023';end if;
 if exists(select 1 from private.advanced_exam_attempts t where t.student_id=actor and t.submitted_at is null and t.deadline>stamp) then raise exception 'Another advanced exam is active' using errcode='55000';end if;
 insert into private.advanced_exam_attempts(exam_id,student_id,started_at,deadline)
 values(e.id,actor,stamp,least(e.closes_at,stamp+make_interval(mins=>e.duration_minutes))) returning id into aid;
 return aid;
end $$;

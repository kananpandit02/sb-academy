-- Recover abandoned timed attempts within the educator's own closed examination.
-- The existing scorer uses saved answers and finalizes each attempt atomically.
create function public.finalize_expired_exam_attempts(p_exam uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare exam private.advanced_exams%rowtype; attempt uuid; processed integer:=0;
begin
 perform private.exam_auth_session();
 perform private.require_academic_educator();
 -- Match result publication's exam lock. Limit work per request.
 select * into exam from private.advanced_exams e
 where e.id=p_exam and private.assessment_teacher(e.batch_id) for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if exam.lifecycle<>'published' or exam.results_released_at is not null or exam.closes_at>clock_timestamp()
 then return 0;end if;
 for attempt in select t.id from private.advanced_exam_attempts t
 where t.exam_id=exam.id and t.submitted_at is null and t.deadline<=statement_timestamp()
 order by t.deadline,t.id limit 25 for update skip locked loop
  perform private.finalize_advanced_attempt(attempt);
  processed:=processed+1;
 end loop;
 return processed;
end $$;
revoke all on function public.finalize_expired_exam_attempts(uuid) from public,anon,authenticated;
grant execute on function public.finalize_expired_exam_attempts(uuid) to authenticated;

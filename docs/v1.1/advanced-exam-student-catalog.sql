-- Candidate only; requires advanced-exam-submission.sql.
begin;
create function public.student_advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,title text,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,attempt_id uuid,deadline timestamptz,submitted_at timestamptz,server_now timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select e.id,e.title,e.opens_at,e.closes_at,e.duration_minutes,t.id,t.deadline,t.submitted_at,statement_timestamp()
 from private.advanced_exams e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 where private.can_access_advanced_free_exam(e.id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
revoke all on function public.student_advanced_exam_catalog(uuid) from public,anon,authenticated;
-- No grants until session binding and isolated tests pass.
commit;

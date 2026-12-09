create function public.academy_activity_report() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; workspace public.account_role; report jsonb;
begin
 actor:=private.require_student_account_operator();
 select private.workspace_role(p.role) into workspace from public.profiles p where p.id=actor;
 select jsonb_build_object(
  'students',(select count(*) from public.profiles where status='active' and role='student'),
  'courses',(select count(*) from public.courses where status='published'),
  'batches',(select count(*) from public.batches b join public.courses c on c.id=b.course_id where c.status='published'),
  'enrollments',(select count(*) from public.enrollments n join public.profiles p on p.id=n.student_id
   where n.status='approved' and p.status='active'),
  'exams',(select count(*) from private.advanced_exams where lifecycle='published'),
  'unreleasedExams',(select count(*) from private.advanced_exams where lifecycle='published'
   and closes_at<=statement_timestamp() and results_released_at is null)
 ) into report;
 if workspace='super_admin' then
  report:=report||jsonb_build_object(
   'educators',(select count(*) from public.profiles p where p.status='active' and (p.role='educator'
    or exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role='educator'))),
   'administrators',(select count(*) from public.profiles p where p.status='active' and (p.role in ('admin','super_admin')
    or exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role in ('admin','super_admin')))));
 end if;
 return report;
end $$;
revoke all on function public.academy_activity_report() from public,anon,authenticated;
grant execute on function public.academy_activity_report() to authenticated;

begin;
-- Existing courses are free for the beta; future paid courses must explicitly disable free enrollment.
alter table public.courses add column is_free boolean not null default true;
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll'));
create function public.enroll_free_course(p_course uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; chosen uuid; existing_status public.enrollment_status;
begin
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.role='student' and p.status='active' and u.email_confirmed_at is not null for share of p;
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
revoke all on function public.enroll_free_course(uuid) from public,anon,authenticated;
grant execute on function public.enroll_free_course(uuid) to authenticated;
commit;

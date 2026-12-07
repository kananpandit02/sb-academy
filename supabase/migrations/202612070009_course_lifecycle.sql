begin;
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish'));
create function public.update_educator_course(p_course uuid,p_title text,p_description text,p_level text,p_locale text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200
 or p_description is null or char_length(p_description)>10000
 or p_level is null or char_length(trim(p_level)) not between 1 and 100
 or p_locale is null or p_locale not in ('en','bn','hi') then
 raise exception 'Invalid course' using errcode='22023'; end if;
 perform 1 from public.courses c join public.course_educators ce on ce.course_id=c.id
 where c.id=p_course and ce.educator_id=actor and c.status='draft' for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 update public.courses set title=trim(p_title),description=p_description,academic_level=trim(p_level),teaching_locale=p_locale where id=p_course;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'course_update',p_course);
 return p_course;
end; $$;
revoke all on function public.update_educator_course(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.update_educator_course(uuid,text,text,text,text) to authenticated;
create function public.publish_educator_course(p_course uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.courses c join public.course_educators ce on ce.course_id=c.id
 where c.id=p_course and ce.educator_id=actor and c.status='draft' for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if not exists(select 1 from public.batches where course_id=p_course) then raise exception 'Batch required' using errcode='22023'; end if;
 update public.courses set status='published' where id=p_course;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'course_publish',p_course);
 return p_course;
end; $$;
revoke all on function public.publish_educator_course(uuid) from public,anon,authenticated;
grant execute on function public.publish_educator_course(uuid) to authenticated;
commit;

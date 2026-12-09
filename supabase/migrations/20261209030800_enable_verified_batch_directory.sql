alter function public.educator_batch_summary(uuid) set schema private;
alter function public.update_educator_batch(uuid,text,integer,text,integer) set schema private;
alter function public.educator_batch_students(uuid,uuid) set schema private;

create function public.educator_batch_summary(p_batch uuid)
returns table(occupied bigint,capacity integer,remaining bigint)
language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return query select * from private.educator_batch_summary(p_batch);
end $$;
create function public.update_educator_batch(p_batch uuid,p_title text,p_capacity integer,p_expected_title text,p_expected_capacity integer)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return private.update_educator_batch(p_batch,p_title,p_capacity,p_expected_title,p_expected_capacity);
end $$;
create function public.educator_batch_students(p_batch uuid,p_after uuid default null)
returns table(student_id uuid,display_name text,enrolled_at timestamptz,released_results bigint,earned_marks bigint,possible_marks numeric)
language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 return query select * from private.educator_batch_students(p_batch,p_after);
end $$;
revoke all on function public.educator_batch_summary(uuid),public.update_educator_batch(uuid,text,integer,text,integer),
 public.educator_batch_students(uuid,uuid) from public,anon,authenticated;
grant execute on function public.educator_batch_summary(uuid),public.update_educator_batch(uuid,text,integer,text,integer),
 public.educator_batch_students(uuid,uuid) to authenticated;

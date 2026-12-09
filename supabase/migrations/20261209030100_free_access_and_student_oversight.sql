-- Preserve existing enrollments. A configured batch limit also bounds new independent
-- registrations per series. The two enrollment types grant different access.
create or replace function public.enroll_independent_free_series(p_series uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; series_batch uuid; seat_limit integer;
begin
 perform private.exam_auth_session();
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and private.workspace_role(p.role)='student' and p.status='active'
 and u.email_confirmed_at is not null for share of p;
 if actor is null then return 'unavailable';end if;

 select batch_id into series_batch from public.test_series where id=p_series;
 if not found then return 'unavailable';end if;
 select capacity into seat_limit from public.batches where id=series_batch for share;
 if not found then return 'unavailable';end if;
 perform 1 from public.test_series where id=p_series and batch_id=series_batch
 and lifecycle='published' and access_model='free' for update;
 if not found then return 'unavailable';end if;
 if not exists(select 1 from public.assessments a where a.series_id=p_series
 and a.batch_id=series_batch and a.published and a.access_model='free') then return 'unavailable';end if;
 if exists(select 1 from public.test_series_enrollments where series_id=p_series and student_id=actor)
 then return 'enrolled';end if;
 if seat_limit is not null and (select count(*) from public.test_series_enrollments where series_id=p_series)>=seat_limit
 then return 'full';end if;
 insert into public.test_series_enrollments(series_id,student_id) values(p_series,actor);
 return 'enrolled';
end $$;

create or replace function public.independent_free_series_catalog(p_after uuid default null)
returns table(id uuid,title text,description text,enrolled boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid()
 and private.workspace_role(p.role)='student' and p.status='active' and u.email_confirmed_at is not null)
 then raise exception 'Not authorized' using errcode='42501';end if;
 return query select s.id,s.title,s.description,
 exists(select 1 from public.test_series_enrollments e where e.series_id=s.id and e.student_id=auth.uid())
 from public.test_series s where s.lifecycle='published' and s.access_model='free'
 and exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id
 and a.published and a.access_model='free')
 and (p_after is null or s.id>p_after) order by s.id limit 51;
end $$;

create function private.require_student_account_operator() returns uuid
language plpgsql set search_path='' as $$
declare actor uuid;
begin
 perform private.exam_auth_session();
 select p.id into actor from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.status='active' and u.email_confirmed_at is not null
 and auth.jwt()->>'aal'='aal2' and private.workspace_role(p.role) in ('admin','super_admin')
 for share of p;
 if actor is null then raise exception 'Not authorized' using errcode='42501';end if;
 return actor;
end $$;
revoke all on function private.require_student_account_operator() from public,anon,authenticated;

-- Exact verified-email lookup keeps the oversight surface limited to the requested student.
create function public.lookup_student_account(p_email text)
returns table(id uuid,display_name text,status public.account_status)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_student_account_operator();
 if p_email is null or length(trim(p_email)) not between 3 and 254 then return;end if;
 return query select p.id,p.display_name,p.status from auth.users u
 join public.profiles p on p.id=u.id where lower(u.email)=lower(trim(p_email))
 and u.email_confirmed_at is not null and p.role='student' and p.id<>actor
 and not exists(select 1 from public.account_role_memberships m where m.user_id=p.id and m.role<>'student')
 limit 2;
end $$;

create function public.change_student_account_status(p_student uuid,p_expected public.account_status,p_status public.account_status)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; current_status public.account_status;
begin
 actor:=private.require_student_account_operator();
 if p_student is null or p_student=actor or p_expected is null or p_status is null
 or not ((p_expected='active' and p_status='suspended') or (p_expected='suspended' and p_status='active'))
 then return 'unavailable';end if;

 select p.status into current_status from public.profiles p join auth.users u on u.id=p.id
 where p.id=p_student and p.role='student' and u.email_confirmed_at is not null for update of p;
 if not found or exists(select 1 from public.account_role_memberships m where m.user_id=p_student and m.role<>'student')
 then return 'unavailable';end if;
 if current_status<>p_expected then return 'conflict';end if;

 update public.profiles set status=p_status where id=p_student;
 insert into private.approval_audit(actor_id,target_id,old_status,new_status)
 values(actor,p_student,current_status,p_status);
 return 'updated';
end $$;

revoke all on function public.independent_free_series_catalog(uuid),public.enroll_independent_free_series(uuid),
 public.lookup_student_account(text),public.change_student_account_status(uuid,public.account_status,public.account_status)
 from public,anon,authenticated;
grant execute on function public.independent_free_series_catalog(uuid),public.enroll_independent_free_series(uuid),
 public.lookup_student_account(text),public.change_student_account_status(uuid,public.account_status,public.account_status)
 to authenticated;

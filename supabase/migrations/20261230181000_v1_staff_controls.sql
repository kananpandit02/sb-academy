-- Expose contact details only for users with academy activity and only to confirmed MFA staff.
create or replace function private.sb_v1_roster()
returns table(id uuid, name text, email text, joined_at timestamptz)
language sql stable security definer set search_path='' as $$
  select u.id,coalesce(nullif(u.raw_user_meta_data->>'full_name',''),'Student'),u.email::text,u.created_at
  from auth.users u join (
    select student_id from public.sb_v1_payment_submissions union
    select student_id from public.sb_v1_attempts union
    select student_id from public.sb_v1_student_entitlements union
    select student_id from public.sb_v1_support_tickets
  ) a on a.student_id=u.id where public.sb_v1_is_admin()
$$;
create or replace function public.sb_v1_roster()
returns table(id uuid, name text, email text, joined_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select * from private.sb_v1_roster()
$$;
revoke all on function private.sb_v1_roster(), public.sb_v1_roster() from public,anon;
grant execute on function private.sb_v1_roster(), public.sb_v1_roster() to authenticated;

-- RLS restricts grants and revocations to verified administrators.
grant insert(student_id,series_id,source,is_active),update(is_active) on public.sb_v1_student_entitlements to authenticated;
create or replace function private.sb_v1_staff_audit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if public.sb_v1_is_admin() then
   insert into public.sb_v1_audit_log(actor_id,action,detail)
   values(auth.uid(),tg_table_name||' '||tg_op,coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id'));
 end if;
 return null;
end $$;
revoke all on function private.sb_v1_staff_audit() from public, anon, authenticated;
do $$
declare tbl text;
begin
 foreach tbl in array array['categories','test_series','tests','questions','student_entitlements','support_tickets','announcements','payment_settings','app_config'] loop
   execute format('create trigger audit_staff after insert or update or delete on public.%I for each row execute function private.sb_v1_staff_audit()', 'sb_v1_'||tbl);
 end loop;
end $$;

-- Preserve the scoring basis of attempts already opened.
create or replace function private.sb_v1_protect_paper()
returns trigger language plpgsql security invoker set search_path='' as $$
declare paper uuid;
begin
 if tg_op='UPDATE' and new.test_id<>old.test_id then raise exception 'Cannot move questions'; end if;
 paper := case when tg_op='DELETE' then old.test_id else new.test_id end;
 if exists (select 1 from public.sb_v1_tests where id=paper and is_published)
   or exists(select 1 from public.sb_v1_attempts where test_id=paper) then
   raise exception 'Edit only unused draft papers';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function private.sb_v1_protect_paper() from public,anon,authenticated;
create trigger protect_paper before insert or update or delete on public.sb_v1_questions
for each row execute function private.sb_v1_protect_paper();
revoke delete on public.sb_v1_test_series, public.sb_v1_tests from authenticated;
revoke update on public.sb_v1_tests from authenticated;
grant update(is_published,is_free_demo,leaderboard_released) on public.sb_v1_tests to authenticated;

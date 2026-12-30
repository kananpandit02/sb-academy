-- Presence is a single server timestamp per account. No device IDs or location.
create table private.sb_v1_student_state (
  student_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz,
  blocked boolean not null default false
);
alter table private.sb_v1_student_state enable row level security;
revoke all on private.sb_v1_student_state from public,anon,authenticated;

create function private.sb_v1_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from public.profiles p left join private.sb_v1_student_state s on s.student_id=p.id
    where p.id=auth.uid() and p.status not in ('suspended','rejected') and not coalesce(s.blocked,false)
  )
$$;

create function private.sb_v1_presence() returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not private.sb_v1_allowed() then return false; end if;
  insert into private.sb_v1_student_state(student_id,seen_at) values(auth.uid(),now())
  on conflict(student_id) do update set seen_at=now()
    where sb_v1_student_state.seen_at is null or sb_v1_student_state.seen_at < now()-interval '45 seconds';
  return true;
end $$;

-- Staff accounts and users with staff memberships cannot be suspended here.
create function private.sb_v1_set_block(p_student uuid,p_block boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not public.sb_v1_is_admin() or p_student=auth.uid() or p_block is null then
    raise insufficient_privilege;
  end if;
  perform 1 from public.profiles p where p.id=p_student and p.role='student'
    and not exists(select from public.account_role_memberships m where m.user_id=p.id and m.role<>'student')
    for update;
  if not found then raise insufficient_privilege; end if;
  insert into private.sb_v1_student_state(student_id,blocked) values(p_student,p_block)
  on conflict(student_id) do update set blocked=excluded.blocked;
  insert into public.sb_v1_audit_log(actor_id,action,detail)
    values(auth.uid(),case when p_block then 'V1_BLOCK' else 'V1_UNBLOCK' end,p_student::text);
  return true;
end $$;

-- Activity includes existing sign-ins, test starts/submissions, receipts, support and foreground pings.
create function private.sb_v1_directory() returns table(
  id uuid,name text,email text,joined_at timestamptz,last_login timestamptz,
  last_seen timestamptz,last_active timestamptz,blocked boolean,profile_status text,locale text
) language sql stable security definer set search_path='' as $$
  select u.id,coalesce(nullif(trim(p.display_name),''),nullif(u.raw_user_meta_data->>'full_name',''),'Student'),
    coalesce(u.email,'')::text,u.created_at,u.last_sign_in_at,s.seen_at,
    greatest(u.last_sign_in_at,s.seen_at,a.ts),coalesce(s.blocked,false),p.status::text,p.locale::text
  from public.profiles p join auth.users u on u.id=p.id
  left join private.sb_v1_student_state s on s.student_id=p.id
  left join (
    select student_id,max(ts) ts from (
      select student_id,coalesce(submitted_at,started_at) ts from public.sb_v1_attempts
      union all select student_id,created_at from public.sb_v1_payment_submissions
      union all select student_id,created_at from public.sb_v1_support_tickets
      union all select student_id,created_at from public.sb_v1_question_bookmarks
    ) events group by student_id
  ) a on a.student_id=p.id
  where (select public.sb_v1_is_admin()) and p.role='student' and u.deleted_at is null
    and not exists(select from public.account_role_memberships m where m.user_id=p.id and m.role<>'student')
$$;

create function private.sb_v1_report(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.sb_v1_is_admin() or not exists(select 1 from public.profiles p where p.id=p_student and p.role='student'
    and not exists(select from public.account_role_memberships m where m.user_id=p.id and m.role<>'student'))
  then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'attempts',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'test',t.title,'series',s.title,'started',a.started_at,'finished',a.submitted_at,
      'status',case when a.status='in_progress' and a.expires_at<=now() then 'expired' else a.status end,
      'score',a.score,'correct',a.correct_count,'wrong',a.wrong_count,'skipped',a.skipped_count,'seconds',a.duration_seconds
    ) order by a.started_at desc)
    from public.sb_v1_attempts a join public.sb_v1_tests t on t.id=a.test_id
    join public.sb_v1_test_series s on s.id=t.series_id where a.student_id=p_student),'[]'::jsonb),
    'topics',coalesce((select jsonb_agg(x order by x.topic,x.attempt) from (
      select a.id attempt,coalesce(nullif(trim(q.topic),''),'General') topic,
        count(*) filter(where v.selected_index=q.correct_index) correct,count(*) total
      from public.sb_v1_attempts a join public.sb_v1_attempt_answers v on v.attempt_id=a.id
      join public.sb_v1_questions q on q.id=v.question_id and q.test_id=a.test_id
      where a.student_id=p_student and a.status='submitted' group by 1,2
    ) x),'[]'::jsonb)
  );
end $$;

create function public.sb_v1_presence() returns boolean language sql security invoker set search_path='' as $$
  select private.sb_v1_presence()
$$;
create function public.sb_v1_set_block(p_student uuid,p_block boolean) returns boolean
language sql security invoker set search_path='' as $$ select private.sb_v1_set_block(p_student,p_block) $$;
create function public.sb_v1_directory() returns table(
  id uuid,name text,email text,joined_at timestamptz,last_login timestamptz,
  last_seen timestamptz,last_active timestamptz,blocked boolean,profile_status text,locale text
) language sql stable security invoker set search_path='' as $$ select * from private.sb_v1_directory() $$;
create function public.sb_v1_report(p_student uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.sb_v1_report(p_student) $$;

-- Restrictive policies cover existing JWTs as well as new sessions.
do $$
declare tbl text;
begin
 foreach tbl in array array['categories','test_series','tests','questions','payment_submissions',
   'payment_settings','student_entitlements','attempts','attempt_answers','question_bookmarks',
   'support_tickets','announcements','audit_log'] loop
   execute format('create policy v1_student_access on public.%I as restrictive for all to authenticated
     using ((select private.sb_v1_allowed())) with check ((select private.sb_v1_allowed()))','sb_v1_'||tbl);
 end loop;
end $$;
create policy sb_proof_access on storage.objects as restrictive for all to authenticated
  using(bucket_id<>'payment-proofs' or (select private.sb_v1_allowed()))
  with check(bucket_id<>'payment-proofs' or (select private.sb_v1_allowed()));

-- Keep elevated implementations out of exposed schemas. Only checked entry points can call them.
alter function public.sb_v1_start_attempt(uuid) set schema private;
revoke all on function private.sb_v1_start_attempt(uuid) from public,anon,authenticated;
create function private.checked_sb_v1_start_attempt(p_test_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not private.sb_v1_allowed() then raise insufficient_privilege; end if;
  return private.sb_v1_start_attempt(p_test_id);
end $$;
create function public.sb_v1_start_attempt(p_test_id uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.checked_sb_v1_start_attempt(p_test_id)
$$;
alter function public.sb_v1_submit_attempt(uuid,jsonb) set schema private;
revoke all on function private.sb_v1_submit_attempt(uuid,jsonb) from public,anon,authenticated;
create function private.checked_sb_v1_submit_attempt(p_attempt_id uuid,p_answers jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not private.sb_v1_allowed() then raise insufficient_privilege; end if;
  return private.sb_v1_submit_attempt(p_attempt_id,p_answers);
end $$;
create function public.sb_v1_submit_attempt(p_attempt_id uuid,p_answers jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.checked_sb_v1_submit_attempt(p_attempt_id,p_answers)
$$;
alter function public.sb_v1_get_test_leaderboard(uuid,integer) set schema private;
revoke all on function private.sb_v1_get_test_leaderboard(uuid,integer) from public,anon,authenticated;
create function private.checked_sb_v1_get_test_leaderboard(p_test_id uuid,p_limit integer default 50) returns table(rank bigint,student_id uuid,display_name text,avatar_url text,score numeric,correct_count integer,wrong_count integer,duration_seconds integer)
language plpgsql security definer set search_path='' as $$
begin
  if not private.sb_v1_allowed() then raise insufficient_privilege; end if;
  return query select * from private.sb_v1_get_test_leaderboard(p_test_id,p_limit);
end $$;
create function public.sb_v1_get_test_leaderboard(p_test_id uuid,p_limit integer default 50) returns table(rank bigint,student_id uuid,display_name text,avatar_url text,score numeric,correct_count integer,wrong_count integer,duration_seconds integer)
language sql security invoker set search_path='' as $$
  select * from private.checked_sb_v1_get_test_leaderboard(p_test_id,p_limit)
$$;
revoke all on function private.sb_v1_allowed(),
  private.sb_v1_presence(),
  public.sb_v1_presence(),
  private.sb_v1_directory(),
  public.sb_v1_directory(),
  private.sb_v1_report(uuid),
  public.sb_v1_report(uuid),
  private.sb_v1_set_block(uuid,boolean),
  public.sb_v1_set_block(uuid,boolean),
  private.checked_sb_v1_start_attempt(uuid),
  public.sb_v1_start_attempt(uuid),
  private.checked_sb_v1_submit_attempt(uuid,jsonb),
  public.sb_v1_submit_attempt(uuid,jsonb),
  private.checked_sb_v1_get_test_leaderboard(uuid,integer),
  public.sb_v1_get_test_leaderboard(uuid,integer) from public,anon;
grant execute on function private.sb_v1_allowed(),
  private.sb_v1_presence(),
  public.sb_v1_presence(),
  private.sb_v1_directory(),
  public.sb_v1_directory(),
  private.sb_v1_report(uuid),
  public.sb_v1_report(uuid),
  private.sb_v1_set_block(uuid,boolean),
  public.sb_v1_set_block(uuid,boolean),
  private.checked_sb_v1_start_attempt(uuid),
  public.sb_v1_start_attempt(uuid),
  private.checked_sb_v1_submit_attempt(uuid,jsonb),
  public.sb_v1_submit_attempt(uuid,jsonb),
  private.checked_sb_v1_get_test_leaderboard(uuid,integer),
  public.sb_v1_get_test_leaderboard(uuid,integer) to authenticated;

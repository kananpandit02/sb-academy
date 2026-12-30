-- V1 staff use the same active profile, session and MFA as the existing web workspace.
create or replace function private.sb_staff_session()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id=p.id and u.email_confirmed_at is not null
    join auth.sessions s on s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
    where p.id=auth.uid() and p.status='active' and auth.jwt()->>'aal'='aal2'
      and (s.not_after is null or s.not_after>statement_timestamp())
      and private.workspace_role(p.role) in ('admin','super_admin')
  )
$$;
revoke all on function private.sb_staff_session() from public,anon;
grant execute on function private.sb_staff_session() to authenticated;
create or replace function public.sb_v1_is_admin()
returns boolean language sql stable security invoker set search_path='' as $$
  select case when auth.uid() is null then false else private.sb_staff_session() end
$$;

create unique index sb_pending_once on public.sb_v1_payment_submissions(student_id,series_id) where status='pending';
create unique index sb_proof_once on public.sb_v1_payment_submissions(screenshot_path);
alter table public.sb_v1_payment_submissions add constraint sb_utr_format check (utr_number ~ '^[0-9]{12}$');
alter policy pay_sub_insert_own on public.sb_v1_payment_submissions with check (
  student_id = auth.uid() and status='pending'
  and split_part(screenshot_path,'/',1)=auth.uid()::text
  and exists (select 1 from storage.objects o where o.bucket_id='payment-proofs'
    and o.name=screenshot_path and o.owner_id=auth.uid()::text)
  and exists (select 1 from public.sb_v1_payment_settings where id=1 and length(trim(upi_id))>0)
  and exists (select 1 from public.sb_v1_test_series s where s.id=series_id
      and s.is_published and s.access_type='paid' and s.price_inr=amount_inr)
  and not exists (select 1 from public.sb_v1_student_entitlements e
      where e.student_id=auth.uid() and e.series_id=sb_v1_payment_submissions.series_id and e.is_active)
);
alter table public.sb_v1_questions add constraint sb_choices_valid check (
  jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 6
  and correct_index < jsonb_array_length(options)
);
alter table public.sb_v1_tests add constraint sb_valid_marks check (positive_marks>0 and negative_marks>=0);
alter policy tests_read_published on public.sb_v1_tests using (
  public.sb_v1_is_admin() or (is_published and exists (
    select 1 from public.sb_v1_test_series s where s.id=series_id and s.is_published))
);
create unique index sb_active_once on public.sb_v1_attempts(student_id,test_id) where status='in_progress';
create index sb_attempt_history on public.sb_v1_attempts(student_id,submitted_at desc) where status='submitted';
create index sb_student_payments on public.sb_v1_payment_submissions(student_id,created_at desc);

-- Return only the caller's progress, even when the caller also has a staff role.
create or replace function public.sb_v1_student_home()
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'categories',(select jsonb_agg(name order by sort_order,name) from public.sb_v1_categories where is_active),
    'series',(select jsonb_agg(s order by sort_order,title) from public.sb_v1_test_series s where is_published),
    'tests',(select jsonb_agg(t order by sort_order,title) from public.sb_v1_tests t where is_published),
    'results',(select jsonb_agg(r) from (
      select distinct on (test_id) id,test_id,score,correct_count,wrong_count,skipped_count,duration_seconds
      from public.sb_v1_attempts where student_id=auth.uid() and status='submitted'
      order by test_id,submitted_at desc) r),
    'access',(select jsonb_agg(series_id) from public.sb_v1_student_entitlements where student_id=auth.uid() and is_active),
    'payments',(select jsonb_agg(p order by created_at desc) from public.sb_v1_payment_submissions p where student_id=auth.uid()),
    'settings',(select to_jsonb(c) from public.sb_v1_payment_settings c where id=1),
    'notices',(select jsonb_agg(n) from (select * from public.sb_v1_announcements where is_published order by created_at desc limit 50) n),
    'bookmarks',(select jsonb_agg(question_id) from public.sb_v1_question_bookmarks where student_id=auth.uid()),
    'tickets',(select jsonb_agg(t) from (select category,message,admin_reply,created_at from public.sb_v1_support_tickets
      where student_id=auth.uid() order by created_at desc limit 20) t)
  )
$$;
revoke execute on function public.sb_v1_student_home() from public,anon;
grant execute on function public.sb_v1_student_home() to authenticated;

create or replace function public.sb_v1_start_attempt(p_test_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_test public.sb_v1_tests%rowtype;
  v_series public.sb_v1_test_series%rowtype;
  v_has_access boolean := false;
  v_attempt public.sb_v1_attempts%rowtype;
  v_questions jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || p_test_id::text, 0));
  select * into v_test from public.sb_v1_tests where id = p_test_id and is_published = true;
  if not found then
    raise exception 'Test not found';
  end if;

  select * into v_series from public.sb_v1_test_series where id = v_test.series_id and is_published = true;
  if not found then
    raise exception 'Test series not found';
  end if;

  -- Check schedule window if configured
  if v_test.scheduled_start_at is not null and now() < v_test.scheduled_start_at then
    raise exception 'This test has not started yet';
  end if;

  if now() >= v_test.scheduled_end_at then
    raise exception 'Test has ended';
  end if;

  update public.sb_v1_attempts set status = 'expired'
    where student_id = v_uid and test_id = p_test_id and status = 'in_progress' and expires_at <= now();

  -- Check entitlement: free series, free demo test, or active student entitlement
  v_has_access := (v_series.access_type = 'free')
    or v_test.is_free_demo
    or exists (
      select 1 from public.sb_v1_student_entitlements e
      where e.student_id = v_uid and e.series_id = v_series.id and e.is_active = true
    );

  if not v_has_access then
    raise exception 'Access locked: unlock this test series first';
  end if;

  -- Reuse active in-progress attempt if present
  select * into v_attempt
  from public.sb_v1_attempts
  where student_id = v_uid and test_id = p_test_id and status = 'in_progress'
  order by attempt_no desc
  limit 1;

  if not found then
    insert into public.sb_v1_attempts (student_id, test_id, attempt_no, started_at, expires_at)
    values (
      v_uid,
      p_test_id,
      coalesce((select max(attempt_no) from public.sb_v1_attempts where student_id = v_uid and test_id = p_test_id), 0) + 1,
      now(),
      least(now() + make_interval(mins => v_test.duration_minutes), v_test.scheduled_end_at)
    )
    returning * into v_attempt;
  end if;

  -- Return questions WITHOUT correct_index or explanation
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'topic', q.topic,
    'prompt', q.prompt,
    'image_url', q.image_url,
    'options', q.options,
    'sort_order', q.sort_order
  ) order by q.sort_order), '[]'::jsonb)
  into v_questions
  from public.sb_v1_questions q
  where q.test_id = p_test_id;

  if jsonb_array_length(v_questions)=0 then raise exception 'Test has no questions'; end if;
  return jsonb_build_object(
    'seconds_left', greatest(0,floor(extract(epoch from v_attempt.expires_at-clock_timestamp()))::integer),
    'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'positive_marks', v_test.positive_marks,
    'negative_marks', v_test.negative_marks,
    'questions', v_questions
  );
end;
$$;


-- Storage evaluates this existing RLS predicate for authenticated object requests.
-- It checks the caller's own recording rights and returns a boolean.
grant execute on function private.recording_object_allowed(text,boolean) to authenticated;

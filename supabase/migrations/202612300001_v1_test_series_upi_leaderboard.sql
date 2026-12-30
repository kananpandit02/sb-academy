-- SΣB Academy v1.0 — Additive Test Series, Free/Paid Access, Manual UPI QR Payments,
-- Entitlements, Server-Authoritative CBT Attempts, Test-Specific Leaderboard,
-- Bookmarks (Mistake Notebook), Support Tickets, and App Version Control.
--
-- Notes:
-- 1. All tables/functions use public schema and Row Level Security (RLS).
-- 2. Designed for high concurrency: unique attempt guards, atomic RPC submission,
--    and duplicate-UTR prevention at the database constraint level.
-- 3. Screenshots must be stored in a PRIVATE Supabase Storage bucket: `payment-proofs`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Helper: Admin check (reuses auth.jwt() app_metadata role or profile role)
-- ---------------------------------------------------------------------------
create or replace function public.sb_v1_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    auth.uid() is not null and auth.jwt() ->> 'aal' = 'aal2' and
    (auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'super_admin', 'owner'),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Dynamic Categories (Class / Exam / Category chips shown on Home)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  kind text not null default 'exam' check (kind in ('class', 'exam', 'category')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.sb_v1_categories enable row level security;

create policy "categories_public_read"
  on public.sb_v1_categories for select
  using (is_active = true or public.sb_v1_is_admin());

create policy "categories_admin_manage"
  on public.sb_v1_categories for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 3. Test Series (Free vs Paid controlled by Admin)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_test_series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category_name text not null,
  tags text[] not null default '{}',
  access_type text not null default 'free' check (access_type in ('free', 'paid')),
  price_inr integer not null default 0 check (price_inr >= 0),
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  has_free_demo boolean not null default true,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.sb_v1_test_series enable row level security;

create policy "series_read_published"
  on public.sb_v1_test_series for select
  using (is_published = true or public.sb_v1_is_admin());

create policy "series_admin_manage"
  on public.sb_v1_test_series for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 4. Individual Tests inside a Series
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_tests (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.sb_v1_test_series(id) on delete cascade,
  title text not null,
  duration_minutes integer not null default 45 check (duration_minutes > 0),
  positive_marks numeric(5,2) not null default 4,
  negative_marks numeric(5,2) not null default 1,
  is_free_demo boolean not null default false,
  is_published boolean not null default false,
  scheduled_start_at timestamptz,
  scheduled_end_at timestamptz,
  leaderboard_released boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_sb_v1_tests_series on public.sb_v1_tests(series_id, sort_order);

alter table public.sb_v1_tests enable row level security;

create policy "tests_read_published"
  on public.sb_v1_tests for select
  using (is_published = true or public.sb_v1_is_admin());

create policy "tests_admin_manage"
  on public.sb_v1_tests for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 5. Questions (Single-choice MCQ with explanation & topic tag)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.sb_v1_tests(id) on delete cascade,
  topic text not null default 'General',
  prompt text not null,
  image_url text,
  options jsonb not null,          -- JSON array of strings ["A", "B", "C", "D"]
  correct_index integer not null check (correct_index >= 0),
  explanation text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_sb_v1_questions_test on public.sb_v1_questions(test_id, sort_order);

alter table public.sb_v1_questions enable row level security;

-- Students can read questions only via authorized RPC or after submitting;
-- Admins have full access.
create policy "questions_admin_manage"
  on public.sb_v1_questions for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 6. Dynamic UPI / QR Payment Settings (Admin updates without new APK)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_payment_settings (
  id integer primary key default 1 check (id = 1),
  upi_id text not null,
  payee_name text not null default 'SΣB Academy',
  qr_image_path text,
  instructions text not null default 'Pay the exact amount using any UPI app, then upload the screenshot and 12-digit UTR number.',
  verification_window text not null default 'Submit 24×7 • Approved within 24 hours',
  updated_at timestamptz not null default now()
);

alter table public.sb_v1_payment_settings enable row level security;

create policy "payment_settings_auth_read"
  on public.sb_v1_payment_settings for select
  using (auth.uid() is not null);

create policy "payment_settings_admin_manage"
  on public.sb_v1_payment_settings for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 7. Manual UPI Payment Submissions (Duplicate UTR strictly blocked!)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_payment_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  series_id uuid not null references public.sb_v1_test_series(id) on delete restrict,
  amount_inr integer not null check (amount_inr > 0),
  utr_number text not null unique,
  screenshot_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_sb_v1_pay_sub_student on public.sb_v1_payment_submissions(student_id, created_at desc);
create index if not exists idx_sb_v1_pay_sub_status on public.sb_v1_payment_submissions(status, created_at asc);

alter table public.sb_v1_payment_submissions enable row level security;

create policy "pay_sub_read_own_or_admin"
  on public.sb_v1_payment_submissions for select
  using (student_id = auth.uid() or public.sb_v1_is_admin());

create policy "pay_sub_insert_own"
  on public.sb_v1_payment_submissions for insert
  with check (student_id = auth.uid() and status = 'pending'
    and split_part(screenshot_path, '/', 1) = auth.uid()::text
    and exists (select 1 from public.sb_v1_test_series s where s.id = series_id
      and s.is_published and s.access_type = 'paid' and s.price_inr = amount_inr));

create policy "pay_sub_admin_update"
  on public.sb_v1_payment_submissions for update
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 8. Student Entitlements (Only server/Admin RPC can grant access)
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_student_entitlements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  series_id uuid not null references public.sb_v1_test_series(id) on delete cascade,
  source text not null default 'manual_upi' check (source in ('manual_upi', 'admin_grant', 'gateway')),
  payment_submission_id uuid references public.sb_v1_payment_submissions(id),
  is_active boolean not null default true,
  granted_at timestamptz not null default now(),
  unique (student_id, series_id)
);

alter table public.sb_v1_student_entitlements enable row level security;

create policy "entitlements_read_own_or_admin"
  on public.sb_v1_student_entitlements for select
  using (student_id = auth.uid() or public.sb_v1_is_admin());

create policy "entitlements_admin_manage"
  on public.sb_v1_student_entitlements for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 9. Concurrent-Safe Exam Attempts & Server-Authoritative Timer
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  test_id uuid not null references public.sb_v1_tests(id) on delete cascade,
  attempt_no integer not null default 1,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'expired')),
  score numeric(7,2) not null default 0,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  skipped_count integer not null default 0,
  duration_seconds integer not null default 0,
  unique (student_id, test_id, attempt_no)
);

create index if not exists idx_sb_v1_attempts_leaderboard
  on public.sb_v1_attempts(test_id, status, score desc, duration_seconds asc);

alter table public.sb_v1_attempts enable row level security;

create policy "attempts_read_own_or_admin"
  on public.sb_v1_attempts for select
  using (student_id = auth.uid() or public.sb_v1_is_admin());

create table if not exists public.sb_v1_attempt_answers (
  attempt_id uuid not null references public.sb_v1_attempts(id) on delete cascade,
  question_id uuid not null references public.sb_v1_questions(id) on delete cascade,
  selected_index integer,
  marked_for_review boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

alter table public.sb_v1_attempt_answers enable row level security;

create policy "attempt_answers_own"
  on public.sb_v1_attempt_answers for all
  using (
    exists (
      select 1 from public.sb_v1_attempts a
      where a.id = attempt_id and (a.student_id = auth.uid() or public.sb_v1_is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.sb_v1_attempts a
      where a.id = attempt_id and a.student_id = auth.uid() and a.status = 'in_progress'
    )
  );

-- ---------------------------------------------------------------------------
-- 10. Bookmarks (Mistake Notebook), Support Tickets & Announcements
-- ---------------------------------------------------------------------------
create table if not exists public.sb_v1_question_bookmarks (
  student_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.sb_v1_questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, question_id)
);

alter table public.sb_v1_question_bookmarks enable row level security;

create policy "bookmarks_own"
  on public.sb_v1_question_bookmarks for all
  using (student_id = auth.uid())
  with check (student_id = auth.uid());

create table if not exists public.sb_v1_support_tickets (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  admin_reply text,
  created_at timestamptz not null default now()
);

alter table public.sb_v1_support_tickets enable row level security;

create policy "tickets_read_own_or_admin"
  on public.sb_v1_support_tickets for select
  using (student_id = auth.uid() or public.sb_v1_is_admin());

create policy "tickets_insert_own"
  on public.sb_v1_support_tickets for insert
  with check (student_id = auth.uid());

create policy "tickets_admin_update"
  on public.sb_v1_support_tickets for update
  using (public.sb_v1_is_admin());

create table if not exists public.sb_v1_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.sb_v1_announcements enable row level security;

create policy "announcements_public_read"
  on public.sb_v1_announcements for select
  using (is_published = true or public.sb_v1_is_admin());

create policy "announcements_admin_manage"
  on public.sb_v1_announcements for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

create table if not exists public.sb_v1_app_config (
  id integer primary key default 1 check (id = 1),
  min_version_code integer not null default 1,
  latest_version_name text not null default '1.0.0',
  apk_download_url text,
  support_whatsapp text,
  support_email text default 'support@sbacademy.in',
  updated_at timestamptz not null default now()
);

alter table public.sb_v1_app_config enable row level security;

create policy "app_config_public_read"
  on public.sb_v1_app_config for select
  using (true);

create policy "app_config_admin_manage"
  on public.sb_v1_app_config for all
  using (public.sb_v1_is_admin())
  with check (public.sb_v1_is_admin());

-- Audit Log for Admin actions (Payment approvals/rejections, grants, settings)
create table if not exists public.sb_v1_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sb_v1_audit_created on public.sb_v1_audit_log(created_at desc);

alter table public.sb_v1_audit_log enable row level security;

create policy "audit_admin_read"
  on public.sb_v1_audit_log for select
  using (public.sb_v1_is_admin());

create policy "audit_admin_insert"
  on public.sb_v1_audit_log for insert
  with check (public.sb_v1_is_admin());

-- ---------------------------------------------------------------------------
-- 11. Atomic RPCs: Payment Review, Start Exam, Submit Exam, Test Leaderboard
-- ---------------------------------------------------------------------------
create or replace function public.sb_v1_review_payment(
  p_submission_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.sb_v1_payment_submissions%rowtype;
begin
  if not public.sb_v1_is_admin() then
    raise exception 'Unauthorized: Admin access required';
  end if;

  select * into v_sub
  from public.sb_v1_payment_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Payment submission not found';
  end if;

  if v_sub.status <> 'pending' then
    raise exception 'Submission already reviewed (status: %)', v_sub.status;
  end if;

  update public.sb_v1_payment_submissions
  set status = case when p_approve then 'approved' else 'rejected' end,
      admin_note = coalesce(p_note, case when p_approve then 'Verified by Admin. Series unlocked.' else 'Rejected by Admin.' end),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_submission_id;

  if p_approve then
    insert into public.sb_v1_student_entitlements (
      student_id, series_id, source, payment_submission_id, is_active, granted_at
    )
    values (
      v_sub.student_id, v_sub.series_id, 'manual_upi', v_sub.id, true, now()
    )
    on conflict (student_id, series_id)
    do update set is_active = true, payment_submission_id = excluded.payment_submission_id, granted_at = now();
  end if;

  insert into public.sb_v1_audit_log (actor_id, action, detail)
  values (
    auth.uid(),
    case when p_approve then 'PAYMENT_APPROVED' else 'PAYMENT_REJECTED' end,
    format('Submission %s (UTR %s, ₹%s) for student %s', p_submission_id, v_sub.utr_number, v_sub.amount_inr, v_sub.student_id)
  );

  return jsonb_build_object('ok', true, 'approved', p_approve, 'submission_id', p_submission_id);
end;
$$;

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

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'positive_marks', v_test.positive_marks,
    'negative_marks', v_test.negative_marks,
    'questions', v_questions
  );
end;
$$;

create or replace function public.sb_v1_submit_attempt(
  p_attempt_id uuid,
  p_answers jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.sb_v1_attempts%rowtype;
  v_test public.sb_v1_tests%rowtype;
  v_q record;
  v_selected integer;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_skipped integer := 0;
  v_score numeric(7,2) := 0;
  v_duration integer;
begin
  select * into v_attempt
  from public.sb_v1_attempts
  where id = p_attempt_id and student_id = v_uid
  for update;

  if not found then
    raise exception 'Attempt not found';
  end if;

  if v_attempt.status = 'submitted' then
    return jsonb_build_object(
      'attempt_id', v_attempt.id,
      'score', v_attempt.score,
      'correct', v_attempt.correct_count,
      'wrong', v_attempt.wrong_count,
      'skipped', v_attempt.skipped_count,
      'duration_seconds', v_attempt.duration_seconds
    );
  end if;

  if v_attempt.status <> 'in_progress' or now() >= v_attempt.expires_at then
    raise exception 'Attempt expired';
  end if;
  select * into v_test from public.sb_v1_tests where id = v_attempt.test_id;

  for v_q in
    select id, correct_index from public.sb_v1_questions where test_id = v_attempt.test_id
  loop
    v_selected := nullif(p_answers ->> v_q.id::text, '')::integer;

    insert into public.sb_v1_attempt_answers (attempt_id, question_id, selected_index, updated_at)
    values (p_attempt_id, v_q.id, v_selected, now())
    on conflict (attempt_id, question_id)
    do update set selected_index = excluded.selected_index, updated_at = now();

    if v_selected is null then
      v_skipped := v_skipped + 1;
    elsif v_selected = v_q.correct_index then
      v_correct := v_correct + 1;
    else
      v_wrong := v_wrong + 1;
    end if;
  end loop;

  v_score := (v_correct * v_test.positive_marks) - (v_wrong * v_test.negative_marks);
  v_duration := greatest(1, extract(epoch from (least(now(), v_attempt.expires_at) - v_attempt.started_at))::integer);

  update public.sb_v1_attempts
  set status = 'submitted',
      submitted_at = now(),
      score = v_score,
      correct_count = v_correct,
      wrong_count = v_wrong,
      skipped_count = v_skipped,
      duration_seconds = v_duration
  where id = p_attempt_id;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'score', v_score,
    'correct', v_correct,
    'wrong', v_wrong,
    'skipped', v_skipped,
    'duration_seconds', v_duration
  );
end;
$$;

create or replace function public.sb_v1_get_test_leaderboard(p_test_id uuid, p_limit integer default 50)
returns table (
  rank bigint,
  student_id uuid,
  display_name text,
  avatar_url text,
  score numeric,
  correct_count integer,
  wrong_count integer,
  duration_seconds integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with best_attempts as (
    select distinct on (a.student_id)
      a.student_id,
      a.score,
      a.correct_count,
      a.wrong_count,
      a.duration_seconds
    from public.sb_v1_attempts a
    join public.sb_v1_tests t on t.id = a.test_id
    join public.sb_v1_test_series s on s.id = t.series_id
    where auth.uid() is not null and t.is_published and s.is_published and t.leaderboard_released
      and a.test_id = p_test_id and a.status = 'submitted'
    order by a.student_id, a.score desc, a.duration_seconds asc
  )
  select
    row_number() over (order by b.score desc, b.duration_seconds asc) as rank,
    b.student_id,
    coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', 'Student') as display_name,
    u.raw_user_meta_data ->> 'avatar_url' as avatar_url,
    b.score,
    b.correct_count,
    b.wrong_count,
    b.duration_seconds
  from best_attempts b
  join auth.users u on u.id = b.student_id
  order by rank asc
  limit least(greatest(p_limit, 1), 100);
$$;

-- Seed default categories (idempotent)
insert into public.sb_v1_categories (name, slug, kind, sort_order) values
  ('Class 10', 'class-10', 'class', 1),
  ('Class 11', 'class-11', 'class', 2),
  ('Class 12', 'class-12', 'class', 3),
  ('WBJEE', 'wbjee', 'exam', 4),
  ('JEE', 'jee', 'exam', 5),
  ('Boards', 'boards', 'category', 6)
on conflict (slug) do nothing;

-- Configure the verified payee before enabling paid purchases.

insert into public.sb_v1_app_config (id, min_version_code, latest_version_name, support_email) values
  (1, 1, '1.0.0', 'support@sbacademy.in')
on conflict (id) do nothing;

-- Limit Data API access even on projects with broad default grants.
revoke all on public.sb_v1_categories,
  public.sb_v1_test_series,
  public.sb_v1_tests,
  public.sb_v1_questions,
  public.sb_v1_payment_settings,
  public.sb_v1_payment_submissions,
  public.sb_v1_student_entitlements,
  public.sb_v1_attempts,
  public.sb_v1_attempt_answers,
  public.sb_v1_question_bookmarks,
  public.sb_v1_support_tickets,
  public.sb_v1_announcements,
  public.sb_v1_app_config,
  public.sb_v1_audit_log from public, anon, authenticated;

grant select on public.sb_v1_categories, public.sb_v1_test_series, public.sb_v1_tests,
  public.sb_v1_announcements, public.sb_v1_app_config to anon, authenticated;
grant select on public.sb_v1_questions, public.sb_v1_payment_settings,
  public.sb_v1_payment_submissions, public.sb_v1_student_entitlements, public.sb_v1_attempts,
  public.sb_v1_attempt_answers, public.sb_v1_question_bookmarks, public.sb_v1_support_tickets,
  public.sb_v1_audit_log to authenticated;
grant insert, update, delete on public.sb_v1_categories, public.sb_v1_test_series,
  public.sb_v1_tests, public.sb_v1_questions, public.sb_v1_payment_settings,
  public.sb_v1_announcements, public.sb_v1_app_config, public.sb_v1_question_bookmarks to authenticated;
grant insert(student_id, series_id, amount_inr, utr_number, screenshot_path)
  on public.sb_v1_payment_submissions to authenticated;
grant insert(student_id, category, message), update(status, admin_reply)
  on public.sb_v1_support_tickets to authenticated;

revoke execute on function public.sb_v1_is_admin() from public;
grant execute on function public.sb_v1_is_admin() to anon, authenticated;
revoke execute on function public.sb_v1_review_payment(uuid,boolean,text),
  public.sb_v1_start_attempt(uuid), public.sb_v1_submit_attempt(uuid,jsonb),
  public.sb_v1_get_test_leaderboard(uuid,integer) from public, anon;
grant execute on function public.sb_v1_review_payment(uuid,boolean,text),
  public.sb_v1_start_attempt(uuid), public.sb_v1_submit_attempt(uuid,jsonb),
  public.sb_v1_get_test_leaderboard(uuid,integer) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy sb_v1_proof_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy sb_v1_proof_read on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and
    ((storage.foldername(name))[1] = (select auth.uid())::text or public.sb_v1_is_admin()));

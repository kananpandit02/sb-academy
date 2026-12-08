-- Minimal dependency fixture for candidate compilation and privilege assertions.
-- Not a replacement for the full Supabase schema or behavioral authorization tests.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.profiles(id uuid primary key, role text, status text);
create table private.advanced_exams(id uuid primary key, batch_id uuid, series_id uuid, title text, lifecycle text, closes_at timestamptz, floor_at_zero boolean);
create table private.advanced_exam_attempts(id uuid primary key, exam_id uuid references private.advanced_exams, student_id uuid, submitted_at timestamptz, deadline timestamptz, score numeric, grading_revision integer, grading_completed_at timestamptz);
create table private.advanced_exam_questions(id uuid primary key, exam_id uuid references private.advanced_exams, marks numeric, position integer, kind text);
create table private.advanced_exam_answers(attempt_id uuid, question_id uuid, marks numeric, grading_feedback text);
create table private.advanced_exam_grade_audit(attempt_id uuid, educator_id uuid, action text check(action in ('draft','commit')), revision integer, changes jsonb);
create function private.assessment_teacher(uuid) returns boolean language sql stable as $$ select false $$;
create function private.can_access_advanced_free_exam(uuid) returns boolean language sql stable as $$ select false $$;
create function private.finalize_advanced_attempt(uuid) returns void language plpgsql as $$ begin return; end $$;

-- Isolated PostgreSQL dependency fixture, not a live Supabase schema.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $fixture$ select null::uuid $fixture$;
create table public.profiles(id uuid primary key,role text,status text);
create table public.test_series(id uuid primary key,batch_id uuid,lifecycle text,access_model text);
create table public.test_series_enrollments(series_id uuid,student_id uuid);
create table public.assessment_attempts(id uuid primary key default gen_random_uuid(),student_id uuid,submitted_at timestamptz,deadline timestamptz);
create table private.fixture_membership(student_id uuid,batch_id uuid);
create function private.assessment_student(b uuid) returns boolean language sql stable as $$ select exists(select 1 from private.fixture_membership where student_id=auth.uid() and batch_id=b) $$;
create table private.advanced_exams(id uuid primary key,batch_id uuid,series_id uuid,title text,lifecycle text,access_model text,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,floor_at_zero boolean);
create table private.advanced_exam_questions(id uuid primary key,exam_id uuid references private.advanced_exams,position integer,kind text,prompt text,marks numeric,negative_marks numeric,options jsonb,right_options jsonb,partial_credit boolean,math boolean);
create table private.advanced_exam_keys(question_id uuid primary key,answer_key jsonb);
-- The multiple-choice index helper is not part of this test's scope; fail closed.
create function private.valid_advanced_indices(jsonb,integer,integer,integer) returns boolean language sql immutable as $$ select false $$;

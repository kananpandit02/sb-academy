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
create table private.advanced_exam_attempts(id uuid primary key, exam_id uuid references private.advanced_exams, student_id uuid, submitted_at timestamptz, deadline timestamptz, score numeric);
create table private.advanced_exam_questions(id uuid primary key, exam_id uuid references private.advanced_exams, marks numeric, position integer, kind text, prompt text, math boolean);
create table private.advanced_exam_answers(attempt_id uuid, question_id uuid, marks numeric, answer jsonb, primary key(attempt_id,question_id));
create function private.assessment_teacher(uuid) returns boolean language sql stable as $$ select false $$;
create function private.can_access_advanced_free_exam(uuid) returns boolean language sql stable as $$ select false $$;
create function private.finalize_advanced_attempt(uuid) returns void language plpgsql as $$ begin return; end $$;
create schema storage;
create table storage.objects(bucket_id text,name text);
create table private.advanced_exam_attachments(id uuid primary key,attempt_id uuid,question_id uuid,student_id uuid,exam_id uuid,format text,byte_size integer,ready_at timestamptz,discarded_at timestamptz,reserved_at timestamptz,object_path text);
-- Trusted student attachment mutation path is outside this fixture's scope.
create function private.lock_exam_attachment_attempt(uuid,uuid,text,uuid) returns private.advanced_exam_attempts language plpgsql as $$ begin raise exception 'Not implemented in fixture' using errcode='42501'; end $$;

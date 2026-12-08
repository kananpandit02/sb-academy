-- Candidate only; after independent-exam-access and advanced-exam-student-catalog.
-- Shared start serialization and advanced JWT-session binding.
-- No API grants. Device admission integration and legacy direct-read policy audit remain mandatory.
begin;
alter table private.advanced_exam_attempts add column auth_session_id uuid;
create function private.exam_auth_session() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare sid text:=auth.jwt()->>'session_id'; actor uuid:=auth.uid(); result uuid;
begin
 if private.has_admitted_session() is distinct from true or actor is null or sid is null or sid !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'Session unavailable' using errcode='42501';end if;
 select s.id into result from auth.sessions s where s.id=sid::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp());
 if not found then raise exception 'Session unavailable' using errcode='42501';end if;
 return result;
end $$;
create function private.guard_exam_start() returns trigger
language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
 if new.student_id is distinct from auth.uid() then raise exception 'Not authorized' using errcode='42501';end if;
 perform 1 from public.profiles p where p.id=new.student_id and p.role='student' and p.status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 perform private.exam_auth_session();
 stamp:=clock_timestamp();
 if exists(select 1 from private.advanced_exam_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp)
 or exists(select 1 from public.assessment_attempts a where a.student_id=new.student_id and a.submitted_at is null and a.deadline>stamp) then
 raise exception 'Another examination is active' using errcode='55000';
 end if;
 return new;
end $$;
create trigger advanced_exam_start_guard before insert on private.advanced_exam_attempts for each row execute function private.guard_exam_start();
create trigger legacy_exam_start_guard before insert on public.assessment_attempts for each row execute function private.guard_exam_start();
create function private.bind_advanced_exam_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.auth_session_id:=private.exam_auth_session();
 return new;
end $$;
create trigger advanced_exam_session_bind before insert on private.advanced_exam_attempts for each row execute function private.bind_advanced_exam_session();
create function private.require_advanced_attempt_session(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.exam_auth_session();
begin
 if not exists(select 1 from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=auth.uid() and a.auth_session_id=sid) then raise exception 'Exam session unavailable' using errcode='42501';end if;
end $$;
-- Wrap existing advanced RPCs rather than duplicating scoring/validation.
alter function public.start_advanced_exam(uuid) set schema private;
alter function private.start_advanced_exam(uuid) rename to start_advanced_exam_internal;
alter function public.read_advanced_attempt(uuid) set schema private;
alter function private.read_advanced_attempt(uuid) rename to read_advanced_attempt_internal;
alter function public.save_advanced_exam_answers(uuid,integer,jsonb) set schema private;
alter function private.save_advanced_exam_answers(uuid,integer,jsonb) rename to save_advanced_exam_answers_internal;
alter function public.submit_advanced_exam(uuid,integer,jsonb) set schema private;
alter function private.submit_advanced_exam(uuid,integer,jsonb) rename to submit_advanced_exam_internal;
create function public.start_advanced_exam(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 perform private.exam_auth_session();
 aid:=private.start_advanced_exam_internal(p_id);
 perform private.require_advanced_attempt_session(aid);
 return aid;
end $$;
create function public.read_advanced_attempt(p_attempt uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.read_advanced_attempt_internal(p_attempt);
end $$;
create function public.save_advanced_exam_answers(p_attempt uuid,p_revision integer,p_answers jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.save_advanced_exam_answers_internal(p_attempt,p_revision,p_answers);
end $$;
create function public.submit_advanced_exam(p_attempt uuid,p_revision integer,p_answers jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_advanced_attempt_session(p_attempt);
 return private.submit_advanced_exam_internal(p_attempt,p_revision,p_answers);
end $$;
revoke all on function private.exam_auth_session(),private.guard_exam_start(),private.bind_advanced_exam_session(),private.require_advanced_attempt_session(uuid),private.start_advanced_exam_internal(uuid),private.read_advanced_attempt_internal(uuid),private.save_advanced_exam_answers_internal(uuid,integer,jsonb),private.submit_advanced_exam_internal(uuid,integer,jsonb),public.start_advanced_exam(uuid),public.read_advanced_attempt(uuid),public.save_advanced_exam_answers(uuid,integer,jsonb),public.submit_advanced_exam(uuid,integer,jsonb) from public,anon,authenticated;
-- Existing pilot attempts with null session IDs fail closed; no silent rebinding.
-- Same-session token refresh preserves attempt access. New login needs an audited recovery policy.
-- A JWT session is not proof of a distinct physical device. Integrate admitted-session checks before grants.
-- Legacy start locking order must be reconciled to profile-first before activation; test concurrent starts,
-- service/educator expiry processing, direct table policies and sign-out/revocation.
commit;

-- Candidate only. Apply after advanced-exam-session-security.sql.
-- Recovery is a trusted backend operation, never a student-callable RPC.
-- Rebind only after the old provider session is absent or expired; no active-session takeover.
begin;
create table private.advanced_exam_recovery_audit(
 id bigint generated always as identity primary key,
 attempt_id uuid not null references private.advanced_exam_attempts(id),
 student_id uuid not null references public.profiles(id),
 old_session_id uuid not null,
 new_session_id uuid not null,
 recovered_at timestamptz not null default clock_timestamp(),
 check(old_session_id<>new_session_id)
);
alter table private.advanced_exam_recovery_audit enable row level security;
revoke all on private.advanced_exam_recovery_audit from public,anon,authenticated;
create index advanced_exam_recovery_attempt_idx on private.advanced_exam_recovery_audit(attempt_id,recovered_at);
-- Serialize session validation with recovery and subsequent mutations in the same transaction.
create or replace function private.require_advanced_attempt_session(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.exam_auth_session();
begin
 perform 1 from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=auth.uid() and a.auth_session_id=sid for update;
 if not found then raise exception 'Exam session unavailable' using errcode='42501';end if;
end $$;
create function public.sb_recover_advanced_exam(p_user uuid,p_session uuid,p_digest text,p_attempt uuid)
returns text language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; stamp timestamptz; admitted boolean;
begin
 if p_user is null or p_session is null or p_attempt is null or p_digest is null then return 'unavailable';end if;
 -- Existing trusted device validator must accept this exact verified identity and credential.
 -- Verify its SQL signature, lock ordering and revocation semantics in isolated staging.
 select public.sb_validate_device(p_user,p_session,p_digest) into admitted;
 if admitted is distinct from true then return 'unavailable';end if;
 perform 1 from public.profiles p where p.id=p_user and p.role='student' and p.status='active' for update;
 if not found then return 'unavailable';end if;
 select * into t from private.advanced_exam_attempts a where a.id=p_attempt and a.student_id=p_user for update;
 if not found or t.auth_session_id is null then return 'unavailable';end if;
 stamp:=clock_timestamp();
 if t.submitted_at is not null then return 'submitted';end if;
 if stamp>=t.deadline then return 'expired';end if;
 if not exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>stamp)) then return 'unavailable';end if;
 if t.auth_session_id=p_session then return 'recovered';end if;
 if exists(select 1 from auth.sessions s where s.id=t.auth_session_id and s.user_id=p_user and (s.not_after is null or s.not_after>stamp)) then return 'active';end if;
 if t.revision>=2147483647 then return 'unavailable';end if;
 if (select count(*) from private.advanced_exam_recovery_audit a where a.attempt_id=t.id)>=3 then return 'limit';end if;
 -- Preserve all persisted answers and the original start/deadline.
 update private.advanced_exam_attempts set auth_session_id=p_session,revision=revision+1 where id=t.id;
 insert into private.advanced_exam_recovery_audit(attempt_id,student_id,old_session_id,new_session_id) values(t.id,p_user,t.auth_session_id,p_session);
 return 'recovered';
end $$;
revoke all on function public.sb_recover_advanced_exam(uuid,uuid,text,uuid) from public,anon,authenticated,service_role;
-- Intentionally no execute grant, even to service_role, until registry signature and security tests pass.
-- The trusted backend must derive user/session/digest internally, never from a student payload.
-- Recovery does not extend access eligibility: subsequent read/save/submit still enforce enrollment.
-- Validate old-session revocation, same-session idempotency, concurrent recovery and save,
-- unauthorized attempt IDs, expired deadlines and preservation of original answers.
commit;

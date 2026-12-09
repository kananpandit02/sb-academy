-- Candidate only. Do not activate until server integration and admin provisioning tests pass.
begin;
create table private.signup_permits (
 challenge_id uuid primary key references private.otp_requests(id) on delete cascade,
 email text not null,
 proof_hash text not null check (proof_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null,
 consumed_at timestamptz
);
alter table private.signup_permits enable row level security;
revoke all on private.signup_permits from public,anon,authenticated;
grant select,insert,update,delete on private.signup_permits to service_role;
create policy signup_permits_service on private.signup_permits for all to service_role using (true) with check (true);
create function public.sb_authorize_signup(p_id uuid,p_email_key text,p_email text,p_proof_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','') <> 'service_role' then return false; end if;
 if p_email is null or length(p_email)>254 or p_proof_hash is null or p_proof_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 insert into private.signup_permits(challenge_id,email,proof_hash,expires_at)
 select r.id,lower(trim(p_email)),p_proof_hash,least(r.requested_at+interval '5 minutes',clock_timestamp()+interval '90 seconds')
 from private.otp_requests r join private.pending_student_registration s on s.challenge_id=r.id
 where r.id=p_id and r.email_key=p_email_key and r.purpose='registration' and r.closed_at is null
 and r.attempts<5 and r.requested_at>clock_timestamp()-interval '5 minutes'
 for update of r
 on conflict(challenge_id) do nothing;
 return found;
end;
$$;
revoke all on function public.sb_authorize_signup(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.sb_authorize_signup(uuid,text,text,text) to service_role;
grant usage on schema private to supabase_auth_admin;
-- Definer helper is callable only by the provider hook role; no direct OTP
-- table access is granted to that role. Lock the challenge before consuming.
create function private.sb_consume_signup_permit(p_email text,p_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare candidate uuid;
begin
 select challenge_id into candidate from private.signup_permits
 where email=p_email and proof_hash=p_hash and consumed_at is null and expires_at>clock_timestamp();
 if not found then return false; end if;
 perform 1 from private.otp_requests r join private.pending_student_registration s on s.challenge_id=r.id
 where r.id=candidate and r.purpose='registration' and r.closed_at is null and r.attempts<5
 and r.requested_at>clock_timestamp()-interval '5 minutes' for update of r;
 if not found then return false; end if;
 update private.signup_permits set consumed_at=clock_timestamp()
 where challenge_id=candidate and email=p_email and proof_hash=p_hash and consumed_at is null and expires_at>clock_timestamp();
 return found;
end;$$;
revoke all on function private.sb_consume_signup_permit(text,text) from public,anon,authenticated,service_role;
grant execute on function private.sb_consume_signup_permit(text,text) to supabase_auth_admin;
create function public.sb_before_user_created(event jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 proof text:=event->'user'->'user_metadata'->>'sb_signup_proof';
 email_address text:=lower(trim(event->'user'->>'email'));
 denied constant jsonb:='{"error":{"http_code":403,"message":"Registration unavailable. Use the academy registration page."}}'::jsonb;
begin
 if event->'user'->'app_metadata'->>'provider' is distinct from 'email'
 or coalesce(event->'user'->>'is_anonymous','false') <> 'false'
 or proof is null or proof !~ '^[0-9a-f]{64}$' or email_address is null then return denied; end if;
 if not private.sb_consume_signup_permit(email_address,encode(sha256(convert_to(proof,'UTF8')),'hex')) then return denied; end if;
 return '{}'::jsonb;
end;
$$;
revoke all on function public.sb_before_user_created(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.sb_before_user_created(jsonb) to supabase_auth_admin;
commit;

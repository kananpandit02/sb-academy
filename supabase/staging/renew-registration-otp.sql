-- Staging candidate; review and test before applying as a production migration.
begin;
create or replace function private.renew_registration_otp_internal(
 p_id uuid, p_email_key text, p_ip_key text, p_terms text, p_privacy text
) returns table(allowed boolean, challenge_id uuid, retry_after_seconds integer)
language plpgsql security definer set search_path = ''
as $$
declare
 pending private.pending_student_registration%rowtype;
 old_request private.otp_requests%rowtype;
 reservation record;
begin
 -- Only the server service role may invoke this capability.
 if coalesce(auth.jwt()->>'role','') <> 'service_role' then
  raise exception 'Unauthorized OTP renewal' using errcode='42501';
 end if;
 -- Same lock order as reserve_otp_request prevents competing renewals.
 perform pg_catalog.pg_advisory_xact_lock(731240004::bigint);
 select * into old_request from private.otp_requests r
 where r.id=p_id and r.email_key=p_email_key and r.purpose='registration'
 and r.closed_at is null and r.requested_at>pg_catalog.clock_timestamp()-interval '15 minutes'
 for update;
 if not found then return query select false,null::uuid,60; return; end if;
 select * into pending from private.pending_student_registration s
 where s.challenge_id=p_id and s.terms_version=p_terms and s.privacy_version=p_privacy
 and s.created_at>pg_catalog.clock_timestamp()-interval '15 minutes'
 for update;
 if not found then return query select false,null::uuid,60; return; end if;
 -- Resending must not reset the original verification attempt budget.
 if old_request.attempts>=5 then return query select false,null::uuid,900; return; end if;
 select * into strict reservation from public.reserve_otp_request('registration',p_email_key,p_ip_key);
 if not reservation.allowed then
  return query select false,null::uuid,reservation.retry_after_seconds; return;
 end if;
 update private.otp_requests r set attempts=old_request.attempts
 where r.id=reservation.challenge_id;
 update private.pending_student_registration s set challenge_id=reservation.challenge_id
 where s.challenge_id=p_id;
 if not found then raise exception 'Registration renewal unavailable'; end if;
 return query select true,reservation.challenge_id,60;
end;
$$;
revoke all on function private.renew_registration_otp_internal(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function private.renew_registration_otp_internal(uuid,text,text,text,text) to service_role;
create or replace function public.renew_registration_otp(
 p_id uuid, p_email_key text, p_ip_key text, p_terms text, p_privacy text
) returns table(allowed boolean, challenge_id uuid, retry_after_seconds integer)
language sql security invoker set search_path = ''
as $wrapper$
 select * from private.renew_registration_otp_internal(p_id,p_email_key,p_ip_key,p_terms,p_privacy);
$wrapper$;
revoke all on function public.renew_registration_otp(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.renew_registration_otp(uuid,text,text,text,text) to service_role;
commit;

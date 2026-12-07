-- Development only. No Auth endpoint wiring or signup enablement.
begin;
create table private.otp_requests (
 id uuid primary key default gen_random_uuid(),
 purpose text not null check(purpose in ('registration','recovery')),
 email_key text not null check(email_key ~ '^[a-f0-9]{64}$'),
 ip_key text not null check(ip_key ~ '^[a-f0-9]{64}$'),
 requested_at timestamptz not null,
 attempts integer not null default 0 check(attempts between 0 and 5),
 closed_at timestamptz
);
create index otp_email_purpose_time_idx on private.otp_requests(email_key,purpose,requested_at desc);
create index otp_ip_time_idx on private.otp_requests(ip_key,requested_at desc);
create index otp_purpose_time_idx on private.otp_requests(purpose,requested_at desc);
create index otp_time_idx on private.otp_requests(requested_at);
alter table private.otp_requests enable row level security;
revoke all on private.otp_requests from public,anon,authenticated;

-- Keys must be HMAC-SHA256 hex of normalized email and trusted client IP,
-- calculated server-side with a dedicated secret (never raw email/IP or plain SHA).
-- Reservations count even on delivery failure: fail closed and avoid duplicate sends.
-- Serialize the short reservation transaction globally to enforce the global budget.
create function public.reserve_otp_request(p_purpose text,p_email_key text,p_ip_key text)
returns table(allowed boolean,challenge_id uuid,retry_after_seconds integer)
language plpgsql security definer set search_path='' as $$
declare
 t timestamptz;
 latest timestamptz;
 oldest_short timestamptz;
 oldest_day timestamptz;
 n_short integer;
 n_day integer;
 n_ip integer;
 n_global integer;
 n_purpose integer;
 new_id uuid;
 wait_seconds integer:=0;
begin
 if p_purpose is null or p_purpose not in ('registration','recovery')
 or p_email_key is null or p_email_key !~ '^[a-f0-9]{64}$'
 or p_ip_key is null or p_ip_key !~ '^[a-f0-9]{64}$' then
  raise exception 'Invalid OTP reservation input' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(731240004::bigint);
 t:=pg_catalog.clock_timestamp();
 select max(requested_at),
 count(*) filter(where requested_at>t-interval '15 minutes'),
 min(requested_at) filter(where requested_at>t-interval '15 minutes'),
 count(*),min(requested_at)
 into latest,n_short,oldest_short,n_day,oldest_day
 from private.otp_requests
 where email_key=p_email_key and purpose=p_purpose and requested_at>t-interval '24 hours';
 if latest>t-interval '60 seconds' then
  wait_seconds:=greatest(wait_seconds,ceil(extract(epoch from latest+interval '60 seconds'-t))::integer);
 end if;
 if n_short>=3 then
  wait_seconds:=greatest(wait_seconds,ceil(extract(epoch from oldest_short+interval '15 minutes'-t))::integer);
 end if;
 if n_day>=5 then
  wait_seconds:=greatest(wait_seconds,ceil(extract(epoch from oldest_day+interval '24 hours'-t))::integer);
 end if;
 select count(*) into n_ip from private.otp_requests where ip_key=p_ip_key and requested_at>t-interval '24 hours';
 select count(*),count(*) filter(where purpose=p_purpose) into n_global,n_purpose
 from private.otp_requests where requested_at>t-interval '24 hours';
 -- Shared IP/global limits are conservative pilot limits; provider totals include other mail.
 -- Return a generic retry interval for these shared quotas; not an exact reset guarantee.
 if n_ip>=20 or n_global>=240 or n_purpose >= (case when p_purpose='registration' then 150 else 90 end) then
  wait_seconds:=greatest(wait_seconds,900);
 end if;
 if wait_seconds>0 then return query select false,null::uuid,wait_seconds;return;end if;
 -- A fresh request invalidates the prior application challenge for this purpose.
 update private.otp_requests set closed_at=t
 where email_key=p_email_key and purpose=p_purpose and closed_at is null;
 insert into private.otp_requests(purpose,email_key,ip_key,requested_at)
 values(p_purpose,p_email_key,p_ip_key,t) returning id into new_id;
 return query select true,new_id,60;
end;$$;
revoke all on function public.reserve_otp_request(text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_otp_request(text,text,text) to service_role;

-- Reserve an attempt BEFORE calling the provider. An attempt counts even on network failure.
-- This tracks app challenges; it cannot invalidate provider tokens or enforce direct Auth requests.
create function public.reserve_otp_attempt(p_id uuid,p_purpose text,p_email_key text)
returns boolean language plpgsql security definer set search_path='' as $$
declare t timestamptz:=pg_catalog.clock_timestamp();
begin
 update private.otp_requests set attempts=attempts+1
 where id=p_id and purpose=p_purpose and email_key=p_email_key
 and closed_at is null and requested_at>t-interval '5 minutes' and attempts<5;
 return found;
end;$$;
revoke all on function public.reserve_otp_attempt(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_otp_attempt(uuid,text,text) to service_role;

-- Close after provider verification success; provider must enforce token single use.
create function public.close_otp_challenge(p_id uuid,p_purpose text,p_email_key text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update private.otp_requests set closed_at=pg_catalog.clock_timestamp()
 where id=p_id and purpose=p_purpose and email_key=p_email_key and closed_at is null and attempts>0;
 return found;
end;$$;
revoke all on function public.close_otp_challenge(uuid,text,text) from public,anon,authenticated;
grant execute on function public.close_otp_challenge(uuid,text,text) to service_role;

-- Invoke from a trusted scheduled maintenance job later. Never delete the live quota window.
create function public.prune_otp_requests() returns bigint
language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 delete from private.otp_requests where requested_at<pg_catalog.clock_timestamp()-interval '48 hours';
 get diagnostics n=row_count;
 return n;
end;$$;
revoke all on function public.prune_otp_requests() from public,anon,authenticated;
grant execute on function public.prune_otp_requests() to service_role;
commit;

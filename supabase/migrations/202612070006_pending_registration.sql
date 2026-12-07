begin;
create table private.pending_student_registration (
 challenge_id uuid primary key references private.otp_requests(id) on delete cascade,
 profile jsonb not null check(jsonb_typeof(profile)='object'),
 terms_version text not null check(length(trim(terms_version)) between 1 and 80),
 privacy_version text not null check(length(trim(privacy_version)) between 1 and 80),
 marketing boolean not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table private.pending_student_registration enable row level security;
revoke all on private.pending_student_registration from public,anon,authenticated;
create function public.stage_student_registration(p_id uuid,p_email_key text,p_profile jsonb,p_terms text,p_privacy text,p_marketing boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_profile is null or jsonb_typeof(p_profile)<>'object' or octet_length(p_profile::text)>8192 then return false;end if;
 if exists(select 1 from jsonb_object_keys(p_profile) k(key) where k.key not in ('full_name','birth_date','mobile_e164','academic_level','class_year','board_university','institution','degree_specialization','target_exam','teaching_language','learning_goals','learning_format')) then return false;end if;
 perform 1 from private.otp_requests where id=p_id and email_key=p_email_key and purpose='registration' and closed_at is null and requested_at>clock_timestamp()-interval '5 minutes' for update;
 if not found then return false;end if;
 insert into private.pending_student_registration(challenge_id,profile,terms_version,privacy_version,marketing) values(p_id,p_profile,p_terms,p_privacy,p_marketing) on conflict do nothing;
 return found;
end;$$;
revoke all on function public.stage_student_registration(uuid,text,jsonb,text,text,boolean) from public,anon,authenticated;
grant execute on function public.stage_student_registration(uuid,text,jsonb,text,text,boolean) to service_role;

-- Trusted caller must first verify the provider signup OTP for this email and user.
-- Consume challenge and activate within one transaction.
create function public.complete_student_registration(p_id uuid,p_email_key text,p_user_id uuid,p_email text)
returns boolean language plpgsql security definer set search_path='' as $$
declare pending private.pending_student_registration%rowtype;
begin
 perform 1 from private.otp_requests where id=p_id and email_key=p_email_key and purpose='registration' and closed_at is null and attempts>0 and requested_at>clock_timestamp()-interval '5 minutes' for update;
 if not found then return false;end if;
 select * into pending from private.pending_student_registration where challenge_id=p_id for update;
 if not found then return false;end if;
 if not public.activate_verified_student(p_user_id,p_email,pending.profile,pending.terms_version,pending.privacy_version,pending.marketing) then return false;end if;
 update private.student_consent set accepted_at=pending.created_at where student_id=p_user_id;
 update private.otp_requests set closed_at=clock_timestamp() where id=p_id;
 delete from private.pending_student_registration where challenge_id=p_id;
 return true;
end;$$;
revoke all on function public.complete_student_registration(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.complete_student_registration(uuid,text,uuid,text) to service_role;
-- Run through trusted scheduled maintenance; no automatic schedule configured yet.
create function public.prune_pending_registrations() returns bigint
language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 delete from private.pending_student_registration p using private.otp_requests o where p.challenge_id=o.id and (o.closed_at is not null or o.requested_at<=clock_timestamp()-interval '5 minutes');
 get diagnostics n=row_count;return n;
end;$$;
revoke all on function public.prune_pending_registrations() from public,anon,authenticated;
grant execute on function public.prune_pending_registrations() to service_role;
commit;

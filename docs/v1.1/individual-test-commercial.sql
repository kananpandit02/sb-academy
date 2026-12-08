-- Candidate only: after test-series-management and test-scheduling-order.
-- Configure future offers without enabling purchases or premium exam access.
begin;
alter table public.assessments add column access_model text not null default 'free' check(access_model in ('free','premium')),
 add column price_paise bigint,
 add constraint assessment_price_valid check(price_paise is null or (access_model='premium' and price_paise between 1 and 1000000000));
create table private.test_offer_audit(
 id bigint generated always as identity primary key,
 assessment_id uuid not null references public.assessments(id),
 actor_id uuid not null references public.profiles(id),
 previous_model text not null,
 previous_price_paise bigint,
 previous_revision integer not null,
 created_at timestamptz not null default now()
);
alter table private.test_offer_audit enable row level security;
revoke all on private.test_offer_audit from public,anon,authenticated;
-- Educators may classify draft tests, but only commercial administrators may set prices
-- through a future explicitly authorized offer workflow. No educator pricing RPC.
create function public.classify_draft_test(p_id uuid,p_revision integer,p_model text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assessments%rowtype;
begin
 actor:=private.require_academic_educator();
 if p_model is null or p_model not in ('free','premium') then return 'invalid';end if;
 select * into a from public.assessments where id=p_id and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if a.scheduling_revision is distinct from p_revision then return 'conflict';end if;
 if a.published or a.scheduling_revision>=2147483647 or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 if a.series_id is not null and not exists(select 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle<>'archived') then return 'unavailable';end if;
 if a.access_model=p_model then return 'updated';end if;
 if a.price_paise is not null then return 'unavailable';end if;
 insert into private.test_offer_audit(assessment_id,actor_id,previous_model,previous_price_paise,previous_revision)
 values(a.id,actor,a.access_model,a.price_paise,a.scheduling_revision);
 update public.assessments set access_model=p_model,scheduling_revision=scheduling_revision+1 where id=a.id;
 return 'updated';
end $$;
-- Prevent premium tests from becoming visible or startable through legacy APIs.
-- A trigger is also a backstop against publishing a paid draft via the old RPC.
create function private.block_unactivated_paid_test() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.published and new.access_model<>'free' then
 raise exception 'Premium test publication is not activated' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function private.block_unactivated_paid_test() from public,anon,authenticated;
create trigger block_unactivated_paid_test before insert or update on public.assessments
 for each row execute function private.block_unactivated_paid_test();
create policy assessment_free_pilot_read on public.assessments as restrictive for select to authenticated using(
 private.assessment_teacher(batch_id) or access_model='free'
);
-- Check start authorization directly as security-definer functions do not rely on RLS.
-- Preserve the latest deployed start RPC contract during activation, not an obsolete implementation.
-- No paid tests may publish while the above trigger is installed.
revoke all on function public.classify_draft_test(uuid,integer,text) from public,anon,authenticated;
-- Future activation gates:
-- 1. Independent series/test entitlement model and verified payment or approved complimentary access.
-- 2. Admin-only pricing audit and immutable purchase price snapshots.
-- 3. Explicit student catalog metadata separate from protected exam content.
-- 4. Review ALL start/save/submit/read/release RPCs and RLS against paid access.
-- 5. Only replace the publication guard after cross-role, direct-RPC and concurrency tests.
commit;

-- Candidate only: requires commerce-orders-foundation and learning_entitlements.
-- No execution grants to API roles. Provider signature and capture authenticity
-- must be verified independently before a trusted worker may call this function.
begin;
alter table public.purchase_orders add column access_duration_days integer check(access_duration_days between 1 and 36500);
alter table public.purchase_orders add column paid_at timestamptz;
create function private.finalize_verified_capture(p_provider text,p_order_ref text,p_payment_ref text,p_amount bigint,p_currency text)
returns text language plpgsql security invoker set search_path='' as $$
declare t private.payment_transactions%rowtype; o public.purchase_orders%rowtype; grant_id uuid; captured_at timestamptz;
begin
 if p_provider is null or p_order_ref is null or p_payment_ref is null or length(trim(p_payment_ref))=0 or p_amount is null or p_currency is distinct from 'INR' then return 'invalid';end if;
 select * into t from private.payment_transactions where provider=p_provider and provider_order_ref=p_order_ref;
 if not found then return 'unknown_order';end if;
 select * into o from public.purchase_orders where id=t.order_id for update;
 if not found then return 'unknown_order';end if;
 select * into t from private.payment_transactions where id=t.id for update;
 if t.amount_paise is distinct from p_amount or o.payable_paise is distinct from p_amount or t.currency is distinct from p_currency or o.currency is distinct from p_currency then return 'amount_mismatch';end if;
 if o.status='paid' then
  if t.status='captured' and t.provider_payment_ref=p_payment_ref then return 'already_paid';end if;
  return 'review';
 end if;
 if o.status not in ('created','pending') or t.status not in ('created','pending') or (t.provider_payment_ref is not null and t.provider_payment_ref<>p_payment_ref) then return 'review';end if;
 perform 1 from public.profiles where id=o.student_id and role='student' and status='active' for share;
 if not found then return 'review';end if;
 captured_at:=clock_timestamp();
 update private.payment_transactions set status='captured',provider_payment_ref=p_payment_ref where id=t.id;
 insert into public.learning_entitlements(student_id,course_id,series_id,source,source_ref,starts_at,ends_at)
 values(o.student_id,o.course_id,o.series_id,'purchase',o.id,captured_at,case when o.access_duration_days is null then null else captured_at+make_interval(days=>o.access_duration_days) end)
 returning id into grant_id;
 insert into private.learning_entitlement_audit(entitlement_id,actor_id,action,reason) values(grant_id,null,'grant','Verified purchase capture');
 update public.purchase_orders set status='paid',paid_at=captured_at where id=o.id;
 return 'paid';
end;$$;
revoke all on function private.finalize_verified_capture(text,text,text,bigint,text) from public,anon,authenticated,service_role;
-- Before enabling: validate gateway events and replay handling, offer snapshots,
-- capacity reservation, access duration, full academic enforcement, reconciliation
-- and refunds. A duplicate provider payment reference raises and rolls back.
commit;

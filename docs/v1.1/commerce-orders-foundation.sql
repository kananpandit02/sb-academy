-- Candidate only; no checkout or payment acceptance enabled.
-- Requires course-commercial-foundation and access-entitlements-foundation.
begin;
create table public.purchase_orders (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete restrict,
 course_id uuid references public.courses(id) on delete restrict,
 series_id uuid references public.test_series(id) on delete restrict,
 currency text not null default 'INR' check(currency='INR'),
 list_price_paise bigint not null check(list_price_paise between 1 and 1000000000),
 discount_paise bigint not null default 0 check(discount_paise>=0),
 payable_paise bigint not null check(payable_paise>0),
 status text not null default 'created' check(status in ('created','pending','paid','failed','cancelled','refunded','partially_refunded','review')),
 request_key uuid not null,
 created_at timestamptz not null default now(),
 check(num_nonnulls(course_id,series_id)=1),
 check(payable_paise=list_price_paise-discount_paise),
 unique(student_id,request_key)
);
create table private.payment_transactions (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.purchase_orders(id),
 provider text not null check(char_length(provider) between 1 and 60),
 provider_order_ref text not null,
 provider_payment_ref text,
 amount_paise bigint not null check(amount_paise>0),
 currency text not null check(currency='INR'),
 status text not null check(status in ('created','pending','captured','failed','refunded','review')),
 created_at timestamptz not null default now(),
 unique(provider,provider_order_ref),
 unique(provider,provider_payment_ref)
);
create table private.payment_webhook_events (
 provider text not null,
 event_ref text not null,
 payload_digest text not null check(payload_digest ~ '^[0-9a-f]{64}$'),
 received_at timestamptz not null default now(),
 processed_at timestamptz,
 primary key(provider,event_ref)
);
alter table public.purchase_orders enable row level security;
alter table private.payment_transactions enable row level security;
alter table private.payment_webhook_events enable row level security;
revoke all on public.purchase_orders,private.payment_transactions,private.payment_webhook_events from public,anon,authenticated;
grant select on public.purchase_orders to authenticated;
create policy own_purchase_orders on public.purchase_orders for select to authenticated using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role='student'));
-- Future trusted checkout creates price snapshots from approved server-side offers.
-- Capture must validate provider signature, amount, currency, order identity and
-- captured status, lock the order, deduplicate events and grant entitlement atomically.
-- No client write privileges, gateway credentials or grant APIs are introduced.
commit;

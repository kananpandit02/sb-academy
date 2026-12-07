-- Candidate; do not apply until entitlement enforcement is tested.
begin;
alter table public.courses add column access_model text;
update public.courses set access_model=case when is_free then 'free' else 'premium' end;
alter table public.courses alter column access_model set default 'free';
alter table public.courses alter column access_model set not null;
alter table public.courses add constraint course_access_model_check check(access_model in ('free','freemium','premium'));
-- Existing free enrollment grants full batch access. Never permit that path
-- for freemium or premium courses until granular entitlements are enforced.
alter table public.courses add constraint course_free_compatibility check(is_free=(access_model='free'));
alter table public.courses add column price_paise bigint;
alter table public.courses add constraint course_price_check check(price_paise is null or (access_model<>'free' and price_paise between 1 and 1000000000));
-- NULL price means not offered for purchase. No gateway or checkout enabled.
-- Existing grants/RLS unchanged. Commercial writes must use a separately
-- authorized and audited admin workflow; never grant student update rights.
commit;

-- Development migration only. Does not enable signup or account activation.
begin;
create table public.student_details (
 student_id uuid primary key references public.profiles(id) on delete cascade,
 full_name text not null check(char_length(trim(full_name)) between 1 and 100),
 birth_date date not null check(birth_date >= date '1900-01-01'),
 mobile_e164 text not null check(mobile_e164 ~ '^\+[1-9][0-9]{7,14}$'),
 academic_level text not null check(academic_level in ('school','ug','pg','exam','other')),
 class_year text check(char_length(class_year)<=80),
 board_university text check(char_length(board_university)<=160),
 institution text check(char_length(institution)<=160),
 degree_specialization text check(char_length(degree_specialization)<=160),
 target_exam text check(char_length(target_exam)<=160),
 teaching_language text not null check(teaching_language in ('en','bn','hi')),
 learning_goals text[] not null default '{}' check(learning_goals <@ array['concept','marks','exam','advanced','skills']::text[] and cardinality(learning_goals)<=5),
 learning_format text check(learning_format in ('live','recorded','practice','all')),
 created_at timestamptz not null default now()
);
alter table public.student_details enable row level security;
revoke all on public.student_details from public,anon,authenticated;
grant select on public.student_details to authenticated;
create policy student_details_read_self on public.student_details for select to authenticated
using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status in ('active','pending')));
-- Consent evidence must be recorded only through a later trusted onboarding workflow.
create table private.student_consent (
 student_id uuid primary key references public.profiles(id) on delete cascade,
 terms_version text not null,
 privacy_version text not null,
 accepted_at timestamptz not null default now(),
 marketing_opt_in boolean not null default false
);
alter table private.student_consent enable row level security;
revoke all on private.student_consent from public,anon,authenticated;
-- No client insert/update, no activation trigger, no public signup enablement.
-- Future server workflow must validate age, verified email, consent and role.
-- Guardian verification remains a release gate for minors.
commit;

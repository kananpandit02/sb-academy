begin;
create type public.course_status as enum ('draft','published','archived');
create type public.enrollment_status as enum ('pending','approved','rejected','withdrawn');
create table public.courses (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 1 and 200),
 description text not null default '' check(char_length(description)<=10000),
 academic_level text not null check(char_length(academic_level) between 1 and 100),
 teaching_locale text not null check(teaching_locale in ('en','bn','hi')),
 status public.course_status not null default 'draft',
 created_at timestamptz not null default now()
);
create index courses_catalog_idx on public.courses(status,academic_level,id);
create table public.course_educators (
 course_id uuid not null references public.courses(id) on delete cascade,
 educator_id uuid not null references public.profiles(id) on delete restrict,
 primary key(course_id,educator_id)
);
create index course_educators_user_idx on public.course_educators(educator_id,course_id);
create table public.batches (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null check(char_length(title) between 1 and 200),
 capacity integer check(capacity>0),
 created_at timestamptz not null default now()
);
create index batches_course_idx on public.batches(course_id,id);
create table public.enrollments (
 batch_id uuid not null references public.batches(id) on delete restrict,
 student_id uuid not null references public.profiles(id) on delete cascade,
 status public.enrollment_status not null default 'pending',
 created_at timestamptz not null default now(),
 primary key(batch_id,student_id)
);
create index enrollment_student_idx on public.enrollments(student_id,status,batch_id);
alter table public.courses enable row level security;
alter table public.course_educators enable row level security;
alter table public.batches enable row level security;
alter table public.enrollments enable row level security;
revoke all on public.courses,public.course_educators,public.batches,public.enrollments from anon,authenticated;
-- No anonymous catalogue exposure until a publication workflow exists.
grant select on public.courses,public.course_educators,public.batches,public.enrollments to authenticated;
create policy educator_assignment_read on public.course_educators for select to authenticated using(educator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='educator' and p.status='active'));
create policy course_read on public.courses for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active')
 and (status='published' or exists(select 1 from public.course_educators ce where ce.course_id=courses.id and ce.educator_id=(select auth.uid())))
);
-- Student reads are scoped to their own enrollment record; no cross-student listing.
create policy enrollment_read_self on public.enrollments for select to authenticated using(student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status='active'));
create policy batch_read on public.batches for select to authenticated using(
 exists(select 1 from public.course_educators ce where ce.course_id=batches.course_id and ce.educator_id=(select auth.uid()))
 or exists(select 1 from public.enrollments e where e.batch_id=batches.id and e.student_id=(select auth.uid()) and e.status='approved')
);
-- All academic writes remain denied to browser clients. Future audited transactional RPCs
-- must check active educator assignment, capacity, role and enrollment status.
commit;

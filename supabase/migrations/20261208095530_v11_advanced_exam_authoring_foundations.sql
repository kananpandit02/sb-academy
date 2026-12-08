-- Candidate only. Series authoring metadata; paid access must not activate until entitlement enforcement.

alter table public.test_series
 add column description text not null default '' check(char_length(description)<=5000),
 add column lifecycle text not null default 'published' check(lifecycle in ('draft','published','archived')),
 add column revision integer not null default 1 check(revision>0),
 add column access_model text not null default 'free' check(access_model in ('free','freemium','premium')),
 add column price_paise bigint,
 add constraint series_price_valid check(price_paise is null or (access_model<>'free' and price_paise between 1 and 1000000000));
-- Existing series remain published/free. New pilot series must use the draft RPC.
create index test_series_batch_idx on public.test_series(batch_id);
create table private.test_series_management_audit(
 id bigint generated always as identity primary key,
 series_id uuid not null references public.test_series(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('create','edit','publish','archive')),
 previous_values jsonb,
 created_at timestamptz not null default now()
);
alter table private.test_series_management_audit enable row level security;
revoke all on private.test_series_management_audit from public,anon,authenticated;
create policy series_lifecycle_read on public.test_series as restrictive for select to authenticated using(
 private.assessment_teacher(batch_id) or lifecycle='published'
);
create function public.create_test_series_draft(p_batch uuid,p_title text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; sid uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(trim(p_description))>5000 then raise exception 'Invalid series' using errcode='22023';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if exists(select 1 from public.test_series s where s.batch_id=p_batch and lower(trim(s.title))=lower(trim(p_title)) and s.lifecycle<>'archived') then raise exception 'Series title already exists' using errcode='23505';end if;
 insert into public.test_series(batch_id,title,description,lifecycle) values(p_batch,trim(p_title),trim(p_description),'draft') returning id into sid;
 insert into private.test_series_management_audit(series_id,actor_id,action) values(sid,actor,'create');
 return sid;
end $$;
create function public.manage_test_series(p_id uuid,p_revision integer,p_action text,p_title text default null,p_description text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype; bid uuid;
begin
 actor:=private.require_academic_educator();
 select batch_id into bid from public.test_series where id=p_id;
 if not found then return 'unavailable';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=bid and ce.educator_id=actor for update of b for share of ce;
 if not found then return 'unavailable';end if;
 select * into s from public.test_series where id=p_id and batch_id=bid for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'edit' then
 if s.lifecycle='archived' or p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(trim(p_description))>5000 then return 'invalid';end if;
 if exists(select 1 from public.test_series x where x.batch_id=bid and x.id<>s.id and x.lifecycle<>'archived' and lower(trim(x.title))=lower(trim(p_title))) then return 'duplicate';end if;
 update public.test_series set title=trim(p_title),description=trim(p_description),revision=revision+1 where id=s.id;
 when 'publish' then
 -- Free-only until the exam access boundary and commercial authorization are tested.
 if s.lifecycle<>'draft' or s.access_model<>'free' or not exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=bid and a.published) then return 'invalid';end if;
 update public.test_series set lifecycle='published',revision=revision+1 where id=s.id;
 when 'archive' then
 -- Conservative compatibility: do not hide series containing published assessments or attempts.
 if s.lifecycle='archived' or exists(select 1 from public.assessments a where a.series_id=s.id and (a.published or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id))) then return 'invalid';end if;
 update public.test_series set lifecycle='archived',revision=revision+1 where id=s.id;
 else return 'invalid';
 end case;
 insert into private.test_series_management_audit(series_id,actor_id,action,previous_values)
 values(s.id,actor,p_action,to_jsonb(s));
 return 'updated';
end $$;
-- Block legacy exam discovery and direct start of tests linked to unpublished series.
-- Start RPC does not rely on RLS: independent lifecycle check is required.
create policy assessment_series_lifecycle_read on public.assessments as restrictive for select to authenticated using(
 private.assessment_teacher(batch_id) or series_id is null or exists(select 1 from public.test_series s where s.id=assessments.series_id and s.batch_id=assessments.batch_id and s.lifecycle='published' and s.access_model='free')
);
create or replace function public.start_assessment(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; v uuid;
begin
 select * into a from public.assessments where id=p_id and published for share;
 if not found or not private.assessment_student(a.batch_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if a.series_id is not null then
 perform 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle='published' and s.access_model='free' for share;
 if not found then raise exception 'Series unavailable' using errcode='42501';end if;
 end if;
 select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid();
 if v is not null then return v;end if;
 if clock_timestamp()<a.opens_at or clock_timestamp()>=a.closes_at then raise exception 'Exam unavailable';end if;
 insert into public.assessment_attempts(assessment_id,student_id,deadline) values(p_id,auth.uid(),least(a.closes_at,clock_timestamp()+make_interval(mins=>a.duration_minutes))) on conflict do nothing returning id into v;
 if v is null then select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid();else insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_start',v);end if;
 return v;
end $$;
revoke all on function public.create_test_series_draft(uuid,text,text),public.manage_test_series(uuid,integer,text,text,text) from public,anon,authenticated;
-- Activation requirements: inspect later migrations for start RPC changes; reconcile legacy create/publish RPCs,
-- lock order and duplicate historical titles; prevent linking to archived series; test student/educator access.
-- Pricing metadata is not a checkout, independent admission, or paid entitlement.

-- Candidate only. Apply after test-series-management.sql.
-- Preserve legacy published exams and attempts; only unattempted drafts may be rescheduled.

alter table public.assessments add column scheduling_revision integer not null default 1 check(scheduling_revision>0),
 add column series_position integer check(series_position between 1 and 10000);
create unique index assessment_series_position_unique on public.assessments(series_id,series_position) where series_id is not null and series_position is not null;
create table private.test_schedule_audit(
 id bigint generated always as identity primary key,
 assessment_id uuid not null references public.assessments(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('schedule','order')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.test_schedule_audit enable row level security;
revoke all on private.test_schedule_audit from public,anon,authenticated;
create function public.reschedule_draft_test(p_id uuid,p_revision integer,p_open timestamptz,p_close timestamptz,p_duration integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assessments%rowtype;
begin
 actor:=private.require_academic_educator();
 if p_open is null or p_close is null or p_duration is null or p_duration not between 1 and 240 or p_open<=clock_timestamp() or p_close<p_open+make_interval(mins=>p_duration) then return 'invalid';end if;
 select * into a from public.assessments where id=p_id and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from a.scheduling_revision then return 'conflict';end if;
 if a.scheduling_revision>=2147483647 or a.published or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 if a.series_id is not null and not exists(select 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle<>'archived' and s.access_model='free') then return 'unavailable';end if;
 update public.assessments set opens_at=p_open,closes_at=p_close,duration_minutes=p_duration,scheduling_revision=scheduling_revision+1 where id=a.id;
 insert into private.test_schedule_audit(assessment_id,actor_id,action,previous_values)
 values(a.id,actor,'schedule',jsonb_build_object('opens_at',a.opens_at,'closes_at',a.closes_at,'duration_minutes',a.duration_minutes,'revision',a.scheduling_revision));
 return 'updated';
end $$;
-- Reorder the entire draft series atomically, with explicit reviewed assessment revisions.
-- Existing unpositioned records remain compatible until the educator sets an order.
create function public.order_draft_series_tests(p_series uuid,p_revision integer,p_ids uuid[],p_revisions integer[])
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype; a public.assessments%rowtype; n integer; i integer;
begin
 actor:=private.require_academic_educator();
 n:=cardinality(p_ids);
 if n is null or n not between 1 and 100 or cardinality(p_revisions) is distinct from n or array_ndims(p_ids)<>1 or array_ndims(p_revisions)<>1 or array_lower(p_ids,1)<>1 or array_lower(p_revisions,1)<>1 or array_position(p_ids,null) is not null or array_position(p_revisions,null) is not null or (select count(distinct x) from unnest(p_ids) x)<>n then return 'invalid';end if;
 select * into s from public.test_series where id=p_series and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.lifecycle<>'draft' or s.access_model<>'free' or s.revision>=2147483647 then return 'unavailable';end if;
 perform 1 from public.assessments where series_id=s.id order by id for update;
 if (select count(*) from public.assessments where series_id=s.id)<>n then return 'conflict';end if;
 for i in 1..n loop
 select * into a from public.assessments where id=p_ids[i] and series_id=s.id and batch_id=s.batch_id;
 if not found or a.scheduling_revision is distinct from p_revisions[i] then return 'conflict';end if;
 if a.published or a.scheduling_revision>=2147483647 or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 end loop;
 insert into private.test_schedule_audit(assessment_id,actor_id,action,previous_values)
 select a.id,actor,'order',jsonb_build_object('series_position',a.series_position,'revision',a.scheduling_revision) from public.assessments a where a.series_id=s.id;
 -- Clear positions before assigning new ones to avoid transient unique conflicts.
 update public.assessments set series_position=null where series_id=s.id;
 for i in 1..n loop
 update public.assessments set series_position=i,scheduling_revision=scheduling_revision+1 where id=p_ids[i];
 end loop;
 update public.test_series set revision=revision+1 where id=s.id;
 return 'updated';
end $$;
revoke all on function public.reschedule_draft_test(uuid,integer,timestamptz,timestamptz,integer),public.order_draft_series_tests(uuid,integer,uuid[],integer[]) from public,anon,authenticated;
-- Before activation, serialize legacy assessment creation/linking against the series lock,
-- reject archived series links at DB level, and verify publish/start lock order.
-- Published test rescheduling, individual access pricing and advanced exams are separate.

-- Candidate only: after test-series-management and test-scheduling-order.
-- Configure future offers without enabling purchases or premium exam access.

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

-- Candidate only; requires test-series-management and individual-test-commercial.
-- Independent enrollment must NEVER create a course/batch enrollment.

create table public.test_series_enrollments(
 series_id uuid not null references public.test_series(id),
 student_id uuid not null references public.profiles(id),
 enrolled_at timestamptz not null default now(),
 primary key(series_id,student_id)
);
create index test_series_enrollment_student_idx on public.test_series_enrollments(student_id,series_id);
alter table public.test_series_enrollments enable row level security;
revoke all on public.test_series_enrollments from public,anon,authenticated;
grant select on public.test_series_enrollments to authenticated;
create policy series_enrollment_own on public.test_series_enrollments for select to authenticated using(
 student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student' and p.status='active')
);
-- Metadata only. No assessment questions, keys or course content.
create function public.independent_free_series_catalog(p_after uuid default null)
returns table(id uuid,title text,description text,enrolled boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select s.id,s.title,s.description,exists(select 1 from public.test_series_enrollments e where e.series_id=s.id and e.student_id=auth.uid())
 from public.test_series s where s.lifecycle='published' and s.access_model='free'
 and exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free')
 and (p_after is null or s.id>p_after) order by s.id limit 51;
end $$;
create function public.enroll_independent_free_series(p_series uuid)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype;
begin
 select p.id into actor from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active' for share;
 if actor is null then return 'unavailable';end if;
 select * into s from public.test_series where id=p_series and lifecycle='published' and access_model='free' for share;
 if not found then return 'unavailable';end if;
 if not exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=s.batch_id and a.published and a.access_model='free') then return 'unavailable';end if;
 insert into public.test_series_enrollments(series_id,student_id) values(s.id,actor) on conflict do nothing;
 return 'enrolled';
end $$;
-- Only an internal predicate; do NOT broaden the existing batch authorization function.
create function private.has_independent_free_test_access(p_assessment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assessments a join public.test_series s on s.id=a.series_id and s.batch_id=a.batch_id
 join public.test_series_enrollments e on e.series_id=s.id
 join public.profiles p on p.id=e.student_id
 where a.id=p_assessment and a.published and a.access_model='free' and s.lifecycle='published' and s.access_model='free'
 and p.id=auth.uid() and p.role='student' and p.status='active')
$$;
revoke all on function public.independent_free_series_catalog(uuid),public.enroll_independent_free_series(uuid),private.has_independent_free_test_access(uuid) from public,anon,authenticated;
-- No grants or exam access changes in this candidate.
-- Before exposing enrollment: extend exam-specific RLS and start/save/submit/expiry/results RPCs consistently.
-- Never expose course materials, classes, assignments, other series, or batch membership through this entitlement.
-- Premium access, admission limits, explicit public visibility and verified-email/device checks require separate review.

-- Isolated V2 authoring storage. Do not attach to legacy integer-mark exam engine.
-- Candidate only; no API grants or production activation.

create table private.advanced_question_sets(
 id uuid primary key default gen_random_uuid(),
 educator_id uuid not null references public.profiles(id),
 title text not null check(char_length(trim(title)) between 1 and 200),
 revision integer not null default 1 check(revision>0),
 archived_at timestamptz,
 created_at timestamptz not null default now()
);
create table private.advanced_questions(
 id uuid primary key default gen_random_uuid(),
 set_id uuid not null references private.advanced_question_sets(id),
 position integer not null check(position between 1 and 100),
 kind text not null check(kind in ('single','multiple','boolean','numeric','blank','matching','written')),
 prompt text not null check(char_length(trim(prompt)) between 1 and 5000),
 marks numeric(5,2) not null check(marks between 0.01 and 100),
 negative_marks numeric(5,2) not null default 0 check(negative_marks between 0 and marks),
 options jsonb,
 right_options jsonb,
 partial_credit boolean not null default false,
 math boolean not null default false,
 unique(set_id,position),
 check(not partial_credit or kind in ('multiple','matching')),
 check(kind<>'written' or negative_marks=0),
 check(case when kind in ('single','multiple','matching') then options is not null and jsonb_typeof(options)='array' else options is null end),
 check(case when kind='matching' then right_options is not null and jsonb_typeof(right_options)='array' else right_options is null end)
);
create table private.advanced_question_keys(
 question_id uuid primary key references private.advanced_questions(id),
 answer_key jsonb not null
);
alter table private.advanced_question_sets enable row level security;
alter table private.advanced_questions enable row level security;
alter table private.advanced_question_keys enable row level security;
revoke all on private.advanced_question_sets,private.advanced_questions,private.advanced_question_keys from public,anon,authenticated;
create index advanced_question_sets_owner on private.advanced_question_sets(educator_id,id);
-- Validate textual options, including uniqueness after trimming.
create function private.valid_advanced_options(v jsonb,minimum integer,maximum integer)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between minimum and maximum then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where jsonb_typeof(x)<>'string' or char_length(trim(x#>>'{}')) not between 1 and 1000) then return false;end if;
 return (select count(distinct normalize(trim(x#>>'{}'))) from jsonb_array_elements(v) x)=jsonb_array_length(v);
end $$;
create function private.valid_advanced_indices(v jsonb,n integer,minimum integer,maximum integer)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between minimum and maximum then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where jsonb_typeof(x)<>'number' or (x#>>'{}') !~ '^[0-9]{1,2}$') then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where (x#>>'{}')::integer>=n) then return false;end if;
 return (select count(distinct x) from jsonb_array_elements(v) x)=jsonb_array_length(v);
end $$;
create function public.create_advanced_question_set(p_title text,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; sid uuid; qid uuid; q jsonb; k jsonb; o jsonb; r jsonb; typ text; m numeric; neg numeric; n integer; pos integer:=0; partial boolean; math_flag boolean;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'Invalid collection' using errcode='22023';end if;
 if jsonb_array_length(p_questions) not between 1 and 100 or octet_length(p_questions::text)>1000000 then raise exception 'Collection limit' using errcode='22023';end if;
 perform 1 from public.profiles where id=actor for update;
 if (select count(*) from private.advanced_question_sets where educator_id=actor)>=100 then raise exception 'Collection quota';end if;
 insert into private.advanced_question_sets(educator_id,title) values(actor,trim(p_title)) returning id into sid;
 for q in select value from jsonb_array_elements(p_questions) loop
 pos:=pos+1;typ:=q->>'kind';k:=q->'answerKey';o:=q->'options';r:=null;
 if jsonb_typeof(q) is distinct from 'object' or q->'version' is distinct from '1'::jsonb or typ is null or typ not in ('single','multiple','boolean','numeric','blank','matching','written') or jsonb_typeof(q->'prompt') is distinct from 'string' or char_length(trim(q->>'prompt')) not between 1 and 5000 or jsonb_typeof(q->'marks') is distinct from 'number' or jsonb_typeof(q->'negativeMarks') is distinct from 'number' then raise exception 'Invalid question %',pos using errcode='22023';end if;
 m:=(q->>'marks')::numeric;neg:=(q->>'negativeMarks')::numeric;
 if m not between 0.01 and 100 or neg not between 0 and m or m<>round(m,2) or neg<>round(neg,2) then raise exception 'Invalid marks %',pos using errcode='22023';end if;
 if (q?'partialCredit' and jsonb_typeof(q->'partialCredit')<>'boolean') or (q?'math' and jsonb_typeof(q->'math')<>'boolean') then raise exception 'Invalid flags %',pos using errcode='22023';end if;
 partial:=coalesce((q->>'partialCredit')::boolean,false);math_flag:=coalesce((q->>'math')::boolean,false);
 if q?'partialCredit' and typ not in ('multiple','matching') then raise exception 'Invalid partial credit %',pos using errcode='22023';end if;
 if typ in ('single','multiple','matching') then
 if not private.valid_advanced_options(o,2,case when typ='matching' then 10 else 8 end) then raise exception 'Invalid options %',pos using errcode='22023';end if;
 n:=jsonb_array_length(o);
 elsif o is not null then raise exception 'Unexpected options %',pos using errcode='22023';end if;
 case typ
 when 'single' then
 if not private.valid_advanced_indices(jsonb_build_array(k),n,1,1) then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'multiple' then
 if not private.valid_advanced_indices(k,n,2,n) then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'boolean' then
 if jsonb_typeof(k) is distinct from 'boolean' then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'numeric' then
 if jsonb_typeof(k) is distinct from 'object' or jsonb_typeof(k->'value') is distinct from 'number' or jsonb_typeof(k->'tolerance') is distinct from 'number' then raise exception 'Invalid numeric key %',pos using errcode='22023';end if;
 if abs((k->>'value')::numeric)>1e15 or (k->>'tolerance')::numeric not between 0 and 1e15 then raise exception 'Invalid numeric range %',pos using errcode='22023';end if;
 k:=jsonb_build_object('value',k->'value','tolerance',k->'tolerance');
 when 'blank' then
 if not private.valid_advanced_options(k,1,20) then raise exception 'Invalid accepted answers %',pos using errcode='22023';end if;
 when 'matching' then
 r:=k->'right';
 if not private.valid_advanced_options(r,n,n) or not private.valid_advanced_indices(k->'pairs',n,n,n) then raise exception 'Invalid matching key %',pos using errcode='22023';end if;
 k:=k->'pairs';
 when 'written' then
 if (k is not null and k<>'null'::jsonb) or neg<>0 then raise exception 'Invalid written key %',pos using errcode='22023';end if;
 k:='null'::jsonb;
 end case;
 insert into private.advanced_questions(set_id,position,kind,prompt,marks,negative_marks,options,right_options,partial_credit,math)
 values(sid,pos,typ,trim(q->>'prompt'),m,neg,o,r,partial,math_flag) returning id into qid;
 insert into private.advanced_question_keys(question_id,answer_key) values(qid,k);
 end loop;
 return sid;
end $$;
revoke all on function private.valid_advanced_options(jsonb,integer,integer),private.valid_advanced_indices(jsonb,integer,integer,integer),public.create_advanced_question_set(text,jsonb) from public,anon,authenticated;
-- Future authorized read/edit RPCs and immutable exam snapshots are separate.
-- No student-facing API, no changes to legacy assessment tables or score RPCs.

-- Candidate only; apply after advanced-question-storage.sql.
-- Existing question IDs remain stable. Content revisions will be separate immutable snapshots.

create table private.advanced_question_set_audit(
 id bigint generated always as identity primary key,
 set_id uuid not null references private.advanced_question_sets(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('rename','archive','restore')),
 previous_title text not null,
 previous_revision integer not null,
 previous_archived_at timestamptz,
 created_at timestamptz not null default now()
);
alter table private.advanced_question_set_audit enable row level security;
revoke all on private.advanced_question_set_audit from public,anon,authenticated;
create function public.advanced_question_catalog(p_after uuid default null,p_archived boolean default false)
returns table(id uuid,title text,revision integer,archived_at timestamptz,question_count bigint,total_marks numeric)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 return query select s.id,s.title,s.revision,s.archived_at,count(q.id),coalesce(sum(q.marks),0)
 from private.advanced_question_sets s left join private.advanced_questions q on q.set_id=s.id
 where s.educator_id=actor and (s.archived_at is not null)=p_archived and (p_after is null or s.id>p_after)
 group by s.id,s.title,s.revision,s.archived_at order by s.id limit 51;
end $$;
create function public.read_advanced_question_set(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; s private.advanced_question_sets%rowtype; payload jsonb;
begin
 actor:=private.require_academic_educator();
 select * into s from private.advanced_question_sets where id=p_id and educator_id=actor for share;
 if not found then return null;end if;
 select coalesce(jsonb_agg(
 jsonb_build_object('version',1,'kind',q.kind,'prompt',q.prompt,'marks',q.marks,'negativeMarks',q.negative_marks,'math',q.math)
 || case when q.options is not null then jsonb_build_object('options',q.options) else '{}'::jsonb end
 || case when q.kind in ('multiple','matching') then jsonb_build_object('partialCredit',q.partial_credit) else '{}'::jsonb end
 || case when q.kind='matching' then jsonb_build_object('answerKey',jsonb_build_object('right',q.right_options,'pairs',k.answer_key))
 when q.kind='written' then '{}'::jsonb else jsonb_build_object('answerKey',k.answer_key) end
 order by q.position),'[]'::jsonb) into payload
 from private.advanced_questions q join private.advanced_question_keys k on k.question_id=q.id where q.set_id=s.id;
 return jsonb_build_object('id',s.id,'title',s.title,'revision',s.revision,'archived_at',s.archived_at,'questions',payload);
end $$;
create function public.manage_advanced_question_set(p_id uuid,p_revision integer,p_action text,p_title text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s private.advanced_question_sets%rowtype;
begin
 actor:=private.require_academic_educator();
 select * into s from private.advanced_question_sets where id=p_id and educator_id=actor for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'rename' then
 if s.archived_at is not null or p_title is null or char_length(trim(p_title)) not between 1 and 200 then return 'invalid';end if;
 update private.advanced_question_sets set title=trim(p_title),revision=revision+1 where id=s.id;
 when 'archive' then
 if s.archived_at is not null then return 'invalid';end if;
 update private.advanced_question_sets set archived_at=clock_timestamp(),revision=revision+1 where id=s.id;
 when 'restore' then
 if s.archived_at is null then return 'invalid';end if;
 update private.advanced_question_sets set archived_at=null,revision=revision+1 where id=s.id;
 else return 'invalid';
 end case;
 insert into private.advanced_question_set_audit(set_id,actor_id,action,previous_title,previous_revision,previous_archived_at)
 values(s.id,actor,p_action,s.title,s.revision,s.archived_at);
 return 'updated';
end $$;
revoke all on function public.advanced_question_catalog(uuid,boolean),public.read_advanced_question_set(uuid),public.manage_advanced_question_set(uuid,integer,text,text) from public,anon,authenticated;
-- Read RPC contains answer keys: educator ownership and MFA required; never use for student routes.
-- Grant only after isolated verification. No hard deletes and no legacy examination changes.

-- Candidate only: apply after advanced-question-storage.sql and advanced-question-management.sql.
-- Content edits create successor collections; prior questions and keys remain immutable.

create table private.advanced_question_successors(
 predecessor_id uuid primary key references private.advanced_question_sets(id),
 successor_id uuid not null unique references private.advanced_question_sets(id),
 actor_id uuid not null references public.profiles(id),
 predecessor_revision integer not null check(predecessor_revision>0),
 created_at timestamptz not null default now(),
 check(predecessor_id<>successor_id)
);
alter table private.advanced_question_successors enable row level security;
revoke all on private.advanced_question_successors from public,anon,authenticated;
create function public.revise_advanced_question_set(p_id uuid,p_revision integer,p_title text,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; source private.advanced_question_sets%rowtype; successor uuid;
begin
 actor:=private.require_academic_educator();
 -- Match collection creation's owner-first lock order.
 perform 1 from public.profiles where id=actor for update;
 select * into source from private.advanced_question_sets where id=p_id and educator_id=actor for update;
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;
 if source.archived_at is not null or source.revision is distinct from p_revision or source.revision>=2147483647 or exists(select 1 from private.advanced_question_successors where predecessor_id=source.id) then raise exception 'Collection revision conflict' using errcode='40001';end if;
 -- Reuse existing validated creation path; invalid payload or quota failure rolls back every change.
 successor:=public.create_advanced_question_set(p_title,p_questions);
 insert into private.advanced_question_successors(predecessor_id,successor_id,actor_id,predecessor_revision)
 values(source.id,successor,actor,source.revision);
 update private.advanced_question_sets set archived_at=clock_timestamp(),revision=revision+1 where id=source.id;
 insert into private.advanced_question_set_audit(set_id,actor_id,action,previous_title,previous_revision,previous_archived_at)
 values(source.id,actor,'archive',source.title,source.revision,source.archived_at);
 return successor;
end $$;
create function public.advanced_question_history(p_id uuid)
returns table(id uuid,title text,revision integer,archived_at timestamptz,predecessor_id uuid,successor_id uuid)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 -- Owner quota bounds the entire chain to at most 100 records. UNION prevents cycles from looping.
 return query with recursive chain(set_id) as (
 select s.id from private.advanced_question_sets s where s.id=p_id and s.educator_id=actor
 union
 select s.id from chain c join private.advanced_question_successors l on l.predecessor_id=c.set_id or l.successor_id=c.set_id
 join private.advanced_question_sets s on s.id=case when l.predecessor_id=c.set_id then l.successor_id else l.predecessor_id end and s.educator_id=actor
 )
 select s.id,s.title,s.revision,s.archived_at,prev.predecessor_id,nxt.successor_id
 from chain c join private.advanced_question_sets s on s.id=c.set_id
 left join private.advanced_question_successors prev on prev.successor_id=s.id
 left join private.advanced_question_successors nxt on nxt.predecessor_id=s.id
 order by s.created_at,s.id limit 100;
end $$;
-- Superseded versions may be reviewed but cannot be restored as active collections.
create or replace function public.manage_advanced_question_set(p_id uuid,p_revision integer,p_action text,p_title text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s private.advanced_question_sets%rowtype;
begin
 actor:=private.require_academic_educator();
 select * into s from private.advanced_question_sets where id=p_id and educator_id=actor for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'rename' then
 if s.archived_at is not null or p_title is null or char_length(trim(p_title)) not between 1 and 200 then return 'invalid';end if;
 update private.advanced_question_sets set title=trim(p_title),revision=revision+1 where id=s.id;
 when 'archive' then
 if s.archived_at is not null then return 'invalid';end if;
 update private.advanced_question_sets set archived_at=clock_timestamp(),revision=revision+1 where id=s.id;
 when 'restore' then
 if s.archived_at is null or exists(select 1 from private.advanced_question_successors where predecessor_id=s.id) then return 'invalid';end if;
 update private.advanced_question_sets set archived_at=null,revision=revision+1 where id=s.id;
 else return 'invalid';
 end case;
 insert into private.advanced_question_set_audit(set_id,actor_id,action,previous_title,previous_revision,previous_archived_at)
 values(s.id,actor,p_action,s.title,s.revision,s.archived_at);
 return 'updated';
end $$;
revoke all on function public.revise_advanced_question_set(uuid,integer,text,jsonb),public.advanced_question_history(uuid) from public,anon,authenticated;
-- Versions count towards existing 100-collection owner quota. No deletion or pruning until retention policy is approved.
-- New RPCs remain ungranted until isolated authorization and concurrency tests pass.

-- Candidate only: after advanced question storage, series management and independent enrollment.
-- Separate from the legacy integer-score engine. No student access or RPC grants yet.

create table private.advanced_exams(
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.batches(id),
 series_id uuid references public.test_series(id),
 source_set_id uuid not null references private.advanced_question_sets(id),
 source_revision integer not null check(source_revision>0),
 created_by uuid not null references public.profiles(id),
 title text not null check(char_length(trim(title)) between 1 and 200),
 opens_at timestamptz not null,
 closes_at timestamptz not null,
 duration_minutes integer not null check(duration_minutes between 1 and 240),
 lifecycle text not null default 'draft' check(lifecycle in ('draft','published','archived')),
 access_model text not null default 'free' check(access_model in ('free','premium')),
 negative_marking boolean not null default false,
 floor_at_zero boolean not null default false,
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 check(closes_at>=opens_at+make_interval(mins=>duration_minutes))
);
create index advanced_exam_batch_idx on private.advanced_exams(batch_id,id);
create index advanced_exam_series_idx on private.advanced_exams(series_id,id) where series_id is not null;
-- Immutable snapshots with independent identifiers. Source revisions never mutate an exam.
create table private.advanced_exam_questions(
 id uuid primary key default gen_random_uuid(),
 exam_id uuid not null references private.advanced_exams(id),
 source_question_id uuid not null references private.advanced_questions(id),
 position integer not null check(position between 1 and 100),
 kind text not null check(kind in ('single','multiple','boolean','numeric','blank','matching','written')),
 prompt text not null,
 marks numeric(5,2) not null check(marks between 0.01 and 100),
 negative_marks numeric(5,2) not null check(negative_marks between 0 and marks),
 options jsonb,
 right_options jsonb,
 partial_credit boolean not null,
 math boolean not null,
 unique(exam_id,position),
 unique(exam_id,source_question_id)
);
create table private.advanced_exam_keys(
 question_id uuid primary key references private.advanced_exam_questions(id),
 answer_key jsonb not null
);
create table private.advanced_exam_audit(
 id bigint generated always as identity primary key,
 exam_id uuid not null references private.advanced_exams(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('create','publish','archive')),
 created_at timestamptz not null default now()
);
alter table private.advanced_exams enable row level security;
alter table private.advanced_exam_questions enable row level security;
alter table private.advanced_exam_keys enable row level security;
alter table private.advanced_exam_audit enable row level security;
revoke all on private.advanced_exams,private.advanced_exam_questions,private.advanced_exam_keys,private.advanced_exam_audit from public,anon,authenticated;
create function public.create_advanced_exam_draft(p_batch uuid,p_series uuid,p_set uuid,p_source_revision integer,p_title text,p_open timestamptz,p_close timestamptz,p_duration integer,p_negative boolean default false,p_floor boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; source private.advanced_question_sets%rowtype; eid uuid; q record; qid uuid; n integer:=0;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_open is null or p_close is null or not isfinite(p_open) or not isfinite(p_close) or p_duration is null or p_duration not between 1 and 240 or p_open<=clock_timestamp() or p_close<p_open+make_interval(mins=>p_duration) or p_negative is null or p_floor is null then raise exception 'Invalid exam schedule or settings' using errcode='22023';end if;
 -- Batch then series then collection lock order for new exam authoring.
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if p_series is not null then
 perform 1 from public.test_series s where s.id=p_series and s.batch_id=p_batch and s.lifecycle in ('draft','published') and s.access_model='free' for share;
 if not found then raise exception 'Series unavailable' using errcode='42501';end if;
 end if;
 select * into source from private.advanced_question_sets where id=p_set and educator_id=actor and archived_at is null for share;
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;
 if source.revision is distinct from p_source_revision then raise exception 'Collection changed' using errcode='40001';end if;
 if (select count(*) from private.advanced_exams where batch_id=p_batch)>=200 then raise exception 'Batch exam quota';end if;
 insert into private.advanced_exams(batch_id,series_id,source_set_id,source_revision,created_by,title,opens_at,closes_at,duration_minutes,negative_marking,floor_at_zero)
 values(p_batch,p_series,source.id,source.revision,actor,trim(p_title),p_open,p_close,p_duration,p_negative,p_floor) returning id into eid;
 for q in select aq.*,k.answer_key from private.advanced_questions aq join private.advanced_question_keys k on k.question_id=aq.id where aq.set_id=source.id order by aq.position loop
 n:=n+1;
 insert into private.advanced_exam_questions(exam_id,source_question_id,position,kind,prompt,marks,negative_marks,options,right_options,partial_credit,math)
 values(eid,q.id,q.position,q.kind,q.prompt,q.marks,case when p_negative then q.negative_marks else 0 end,q.options,q.right_options,q.partial_credit,q.math) returning id into qid;
 insert into private.advanced_exam_keys(question_id,answer_key) values(qid,q.answer_key);
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_questions where set_id=source.id) then raise exception 'Incomplete collection' using errcode='22023';end if;
 insert into private.advanced_exam_audit(exam_id,actor_id,action) values(eid,actor,'create');
 return eid;
end $$;
revoke all on function public.create_advanced_exam_draft(uuid,uuid,uuid,integer,text,timestamptz,timestamptz,integer,boolean,boolean) from public,anon,authenticated;
-- No publication RPC or student-facing read path in this stage.
-- Series archival must account for advanced exams before publication can activate.
-- Quota is a conservative pilot bound, not a measured capacity guarantee.

-- Candidate only. Requires advanced-exam-foundation.sql.

create function public.advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,batch_id uuid,series_id uuid,title text,lifecycle text,revision integer,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,question_count bigint,total_marks numeric,negative_marking boolean,floor_at_zero boolean)
language plpgsql security definer set search_path='' as $$
begin
 perform private.require_academic_educator();
 return query select e.id,e.batch_id,e.series_id,e.title,e.lifecycle,e.revision,e.opens_at,e.closes_at,e.duration_minutes,
 (select count(*) from private.advanced_exam_questions q where q.exam_id=e.id),
 (select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),
 e.negative_marking,e.floor_at_zero
 from private.advanced_exams e where private.assessment_teacher(e.batch_id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
create function public.manage_advanced_exam_draft(p_id uuid,p_revision integer,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; e private.advanced_exams%rowtype; bid uuid; sid uuid; n bigint;
begin
 actor:=private.require_academic_educator();
 select x.batch_id,x.series_id into bid,sid from private.advanced_exams x where x.id=p_id;
 if not found then return 'unavailable';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=bid and ce.educator_id=actor for update of b for share of ce;
 if not found then return 'unavailable';end if;
 if sid is not null then
 perform 1 from public.test_series s where s.id=sid and s.batch_id=bid and s.lifecycle in ('draft','published') and s.access_model='free' for share;
 if not found then return 'unavailable';end if;
 end if;
 select * into e from private.advanced_exams where id=p_id and batch_id=bid for update;
 if not found or e.series_id is distinct from sid then return 'unavailable';end if;
 if e.revision is distinct from p_revision then return 'conflict';end if;
 if e.lifecycle<>'draft' or e.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'publish' then
 -- No student-facing access granted by this candidate. Publication is a metadata transition.
 if e.access_model<>'free' or e.opens_at<=clock_timestamp() then return 'invalid';end if;
 select count(*) into n from private.advanced_exam_questions q join private.advanced_exam_keys k on k.question_id=q.id where q.exam_id=e.id;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_exam_questions q where q.exam_id=e.id) then return 'invalid';end if;
 update private.advanced_exams set lifecycle='published',revision=revision+1 where id=e.id;
 when 'archive' then
 update private.advanced_exams set lifecycle='archived',revision=revision+1 where id=e.id;
 else return 'invalid';
 end case;
 insert into private.advanced_exam_audit(exam_id,actor_id,action) values(e.id,actor,p_action);
 return 'updated';
end $$;
-- Prevent archiving a series that has published advanced exams, even via legacy RPC.
create function private.guard_advanced_series_archive() returns trigger language plpgsql set search_path='' as $$
begin
 if new.lifecycle='archived' and old.lifecycle is distinct from new.lifecycle and exists(select 1 from private.advanced_exams e where e.series_id=old.id and e.lifecycle='published') then
 raise exception 'Series contains published advanced exams' using errcode='23514';
 end if;
 return new;
end $$;
create trigger guard_advanced_series_archive before update of lifecycle on public.test_series for each row execute function private.guard_advanced_series_archive();
revoke all on function public.advanced_exam_catalog(uuid),public.manage_advanced_exam_draft(uuid,integer,text),private.guard_advanced_series_archive() from public,anon,authenticated;
-- Activation must reconcile series publication criteria (currently legacy exams only).
-- No student APIs, premium publication, or live grants.

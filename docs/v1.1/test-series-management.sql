-- Candidate only. Series authoring metadata; paid access must not activate until entitlement enforcement.
begin;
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
commit;

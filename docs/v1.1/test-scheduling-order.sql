-- Candidate only. Apply after test-series-management.sql.
-- Preserve legacy published exams and attempts; only unattempted drafts may be rescheduled.
begin;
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
commit;

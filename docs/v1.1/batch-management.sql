-- Candidate only; test on isolated database before enabling.
begin;
create table private.batch_change_events(
 id bigint generated always as identity primary key,
 batch_id uuid not null references public.batches(id),
 actor_id uuid not null references public.profiles(id),
 previous_values jsonb not null,
 new_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.batch_change_events enable row level security;
revoke all on private.batch_change_events from public,anon,authenticated;
create function public.educator_batch_summary(p_batch uuid)
returns table(occupied bigint,capacity integer,remaining bigint)
language plpgsql security definer set search_path='' as $$
declare actor uuid; cap integer; used bigint;
begin
 actor:=private.require_academic_educator();
 select b.capacity into cap from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select count(*) into used from public.enrollments e where e.batch_id=p_batch and e.status='approved';
 return query select used,cap,case when cap is null then null else greatest(0::bigint,cap-used) end;
end $$;
create function public.update_educator_batch(p_batch uuid,p_title text,p_capacity integer,p_expected_title text,p_expected_capacity integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; b public.batches%rowtype; cid uuid; used bigint;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or (p_capacity is not null and p_capacity not between 1 and 500) then return 'invalid';end if;
 select x.course_id into cid from public.batches x join public.course_educators ce on ce.course_id=x.course_id where x.id=p_batch and ce.educator_id=actor;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 -- Same course-first lock order as existing free enrollment.
 perform 1 from public.courses c join public.course_educators ce on ce.course_id=c.id where c.id=cid and ce.educator_id=actor and c.status in ('draft','published') for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into b from public.batches where id=p_batch and course_id=cid for update;
 if not found then return 'unavailable';end if;
 if b.title is distinct from p_expected_title or b.capacity is distinct from p_expected_capacity then return 'conflict';end if;
 select count(*) into used from public.enrollments where batch_id=p_batch and status='approved';
 if p_capacity is not null and p_capacity<used then return 'capacity_below_enrollment';end if;
 update public.batches set title=trim(p_title),capacity=p_capacity where id=p_batch;
 insert into private.batch_change_events(batch_id,actor_id,previous_values,new_values) values(p_batch,actor,jsonb_build_object('title',b.title,'capacity',b.capacity),jsonb_build_object('title',trim(p_title),'capacity',p_capacity));
 return 'updated';
end $$;
revoke all on function public.educator_batch_summary(uuid),public.update_educator_batch(uuid,text,integer,text,integer) from public,anon,authenticated;
-- Enable authenticated execute only after authorization and concurrency tests.
commit;

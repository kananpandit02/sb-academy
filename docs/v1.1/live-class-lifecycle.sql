-- Candidate only. Apply together with the cancellation-aware list and agenda.
begin;
alter table public.live_classes add column cancelled_at timestamptz;
alter table public.live_classes add column revision integer not null default 0;
create table private.live_class_changes (
 id bigint generated always as identity primary key,
 class_id uuid not null references public.live_classes(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('reschedule','cancel')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.live_class_changes enable row level security;
revoke all on private.live_class_changes from public,anon,authenticated;
create function public.manage_live_class(p_id uuid,p_revision integer,p_action text,p_start timestamptz default null,p_end timestamptz default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_id and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into v from public.live_classes where id=p_id for update;
 if not found or v.cancelled_at is not null or v.starts_at<=clock_timestamp() then return 'unavailable';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 if p_action='reschedule' then
 if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_start<=clock_timestamp() or p_end<=p_start or p_end>p_start+interval '8 hours' then return 'invalid';end if;
 if exists(select 1 from public.live_classes l where l.batch_id=v.batch_id and l.id<>v.id and l.cancelled_at is null and l.starts_at<p_end and l.ends_at>p_start) then return 'overlap';end if;
 update public.live_classes set starts_at=p_start,ends_at=p_end,revision=revision+1 where id=p_id;
 elsif p_action='cancel' then
 update public.live_classes set cancelled_at=clock_timestamp(),revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.live_class_changes(class_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.manage_live_class(uuid,integer,text,timestamptz,timestamptz) from public,anon,authenticated;
-- Existing schedule_live_class currently counts cancelled slots as occupied.
-- Replace its overlap predicate to exclude cancelled_at before enabling cancellation.
-- No execution grant until all list/agenda and scheduling changes are tested.
commit;

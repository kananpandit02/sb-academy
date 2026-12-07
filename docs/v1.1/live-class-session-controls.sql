-- Candidate only; depends on live-class-lifecycle.sql and scheduling compatibility.
begin;
alter table public.live_classes add column actual_started_at timestamptz;
alter table public.live_classes add column actual_ended_at timestamptz;
alter table public.live_classes add constraint live_class_actual_times check(actual_ended_at is null or (actual_started_at is not null and actual_ended_at>=actual_started_at));
alter table private.live_class_changes drop constraint live_class_changes_action_check;
alter table private.live_class_changes add constraint live_class_changes_action_check check(action in ('reschedule','cancel','start','end','extend'));
create function public.control_live_class(p_id uuid,p_revision integer,p_action text,p_minutes integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.live_classes%rowtype; ts timestamptz; new_end timestamptz;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.live_classes l join public.batches b on b.id=l.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where l.id=p_id and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into v from public.live_classes where id=p_id for update;
 if not found or v.cancelled_at is not null or v.actual_ended_at is not null then return 'unavailable';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 ts:=clock_timestamp();
 if p_action='start' then
  if v.actual_started_at is not null or ts<v.starts_at or ts>=v.ends_at then return 'unavailable';end if;
  update public.live_classes set actual_started_at=ts,revision=revision+1 where id=p_id;
 elsif p_action='end' then
  if v.actual_started_at is null then return 'unavailable';end if;
  update public.live_classes set actual_ended_at=ts,revision=revision+1 where id=p_id;
 elsif p_action='extend' then
  if v.actual_started_at is null or ts>=v.ends_at or p_minutes is null or p_minutes not between 1 and 120 then return 'invalid';end if;
  new_end:=v.ends_at+make_interval(mins=>p_minutes);
  if new_end>v.starts_at+interval '8 hours' then return 'invalid';end if;
  if exists(select 1 from public.live_classes l where l.batch_id=v.batch_id and l.id<>v.id and l.cancelled_at is null and l.starts_at<new_end and l.ends_at>v.starts_at) then return 'overlap';end if;
  update public.live_classes set ends_at=new_end,revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.live_class_changes(class_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.control_live_class(uuid,integer,text,integer) from public,anon,authenticated;
-- No execute grant before isolated tests. Academy status only; no provider control.
-- Ended sessions retain scheduled slots; no early reuse until scheduling policy reviewed.
commit;

-- Candidate only. Apply after device-notification-outbox.sql.
-- Service-only queue operations. Provider must support event-key idempotency.
begin;
alter table private.device_notification_outbox
 add column lease_id uuid,
 add column lease_until timestamptz,
 add constraint device_notification_lease_pair check ((lease_id is null)=(lease_until is null));
grant select on private.device_security_events to service_role;
grant select on auth.users to service_role;
create function public.sb_claim_device_notifications(p_limit integer default 10)
returns table(event_key text,claim_id uuid,email text,locale text,device_label text,occurred_at timestamptz)
language sql security invoker set search_path='' as $$
 with candidates as (
  select o.event_id
  from private.device_notification_outbox o
  join auth.users u on u.id=o.user_id
  where o.delivered_at is null and o.attempts<10
   and o.next_attempt_at<=clock_timestamp()
   and (o.lease_until is null or o.lease_until<=clock_timestamp())
   and u.email_confirmed_at is not null and u.email is not null
  order by o.next_attempt_at,o.event_id
  limit greatest(0,least(coalesce(p_limit,0),25))
  for update of o skip locked
 ), claimed as (
  update private.device_notification_outbox o
  set lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '5 minutes',
      attempts=o.attempts+1
  from candidates c where o.event_id=c.event_id
  returning o.event_id,o.user_id,o.lease_id
 )
 select 'sb-device-'||c.event_id::text,c.lease_id,u.email,
 case when p.locale::text in ('en','bn','hi') then p.locale::text else 'en' end,
 d.display_label,e.occurred_at
 from claimed c
 join auth.users u on u.id=c.user_id
 join public.profiles p on p.id=c.user_id
 join private.device_security_events e on e.id=c.event_id and e.user_id=c.user_id
 join private.registered_devices d on d.id=e.device_id and d.user_id=c.user_id;
$$;
create function public.sb_finish_device_notification(p_event_key text,p_claim uuid,p_delivered boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_event_key is null or p_event_key !~ '^sb-device-[0-9]{1,19}$' or p_claim is null or p_delivered is null then return false; end if;
 update private.device_notification_outbox o
 set delivered_at=case when p_delivered then clock_timestamp() else null end,
 next_attempt_at=case when p_delivered then o.next_attempt_at else clock_timestamp()+make_interval(secs=>least(21600,60*power(2,least(o.attempts-1,9))::integer)) end,
 lease_id=null,lease_until=null
 where 'sb-device-'||o.event_id::text=p_event_key and o.lease_id=p_claim
 and o.lease_until>clock_timestamp() and o.delivered_at is null;
 return found;
end;$$;
revoke all on function public.sb_claim_device_notifications(integer),public.sb_finish_device_notification(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.sb_claim_device_notifications(integer),public.sb_finish_device_notification(text,uuid,boolean) to service_role;
-- Attempts exhausted at 10 remain available for trusted operational review.
-- No provider transport or scheduler is enabled; validate permissions and concurrency in isolation.
commit;

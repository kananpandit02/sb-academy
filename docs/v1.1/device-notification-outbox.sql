-- Candidate only. Apply after device-session-admission.sql.
-- Transactional outbox: delivery worker is separate and not enabled by this SQL.
begin;
create table private.device_notification_outbox (
 event_id bigint primary key references private.device_security_events(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default clock_timestamp(),
 delivered_at timestamptz,
 attempts integer not null default 0 check(attempts between 0 and 10),
 next_attempt_at timestamptz not null default clock_timestamp()
);
alter table private.device_notification_outbox enable row level security;
revoke all on private.device_notification_outbox from public,anon,authenticated;
grant insert,select,update on private.device_notification_outbox to service_role;
create index device_notification_pending_idx on private.device_notification_outbox(next_attempt_at) where delivered_at is null and attempts<10;
create function private.enqueue_device_notification()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.event_type='device_registered' then
  insert into private.device_notification_outbox(event_id,user_id) values(new.id,new.user_id) on conflict(event_id) do nothing;
 end if;
 return new;
end;$$;
revoke all on function private.enqueue_device_notification() from public,anon,authenticated;
grant execute on function private.enqueue_device_notification() to service_role;
create trigger enqueue_device_notification after insert on private.device_security_events
for each row execute function private.enqueue_device_notification();
-- The future worker must resolve the verified email server-side, use idempotency
-- keys, bounded retries and atomic claims, and avoid logging credentials.
-- No email delivery or provider session termination is performed here.
commit;

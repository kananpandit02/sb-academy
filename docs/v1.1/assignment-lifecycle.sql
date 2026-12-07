-- Unapplied candidate. Existing assignments remain published.
begin;
alter table public.assignments add column lifecycle text not null default 'published' check(lifecycle in ('draft','published','archived'));
alter table public.assignments add column revision integer not null default 0 check(revision>=0);
create table private.assignment_lifecycle_events(
 id bigint generated always as identity primary key,
 assignment_id uuid not null references public.assignments(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('edit','extend','archive','publish','unpublish')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.assignment_lifecycle_events enable row level security;
revoke all on private.assignment_lifecycle_events from public,anon,authenticated;
-- Students retain access to archived assignments only if they submitted.
-- Avoid recursive submission/assignment RLS through a narrowly scoped helper.
create function private.has_own_assignment_submission(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.assignment_submissions s where s.assignment_id=p_id and s.student_id=(select auth.uid()))
$$;
revoke all on function private.has_own_assignment_submission(uuid) from public,anon,authenticated;
grant execute on function private.has_own_assignment_submission(uuid) to authenticated;
create policy assignment_lifecycle_visibility on public.assignments as restrictive for select to authenticated using (
 lifecycle='published' or
 (lifecycle='archived' and private.has_own_assignment_submission(id)) or
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role='educator' and (select auth.jwt()->>'aal')='aal2')
);
create function public.manage_assignment(p_id uuid,p_revision integer,p_action text,p_title text default null,p_instructions text default null,p_due timestamptz default null,p_max integer default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.assignments%rowtype; submitted boolean;
begin
 actor:=private.require_academic_educator();
 select a.* into v from public.assignments a join public.batches b on b.id=a.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where a.id=p_id and ce.educator_id=actor for update of a for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 select exists(select 1 from public.assignment_submissions s where s.assignment_id=p_id) into submitted;
 if p_action='edit' then
 if v.lifecycle='archived' or submitted or (v.lifecycle='published' and v.due_at<=clock_timestamp()) then return 'unavailable';end if;
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_instructions is null or char_length(trim(p_instructions)) not between 1 and 10000 or p_due is null or p_due<=clock_timestamp() or p_max is null or p_max not between 1 and 1000 then return 'invalid';end if;
 update public.assignments set title=trim(p_title),instructions=trim(p_instructions),due_at=p_due,max_marks=p_max,revision=revision+1 where id=p_id;
 elsif p_action='extend' then
 if v.lifecycle<>'published' or p_due is null or p_due<=greatest(v.due_at,clock_timestamp()) then return 'invalid';end if;
 update public.assignments set due_at=p_due,revision=revision+1 where id=p_id;
 elsif p_action='archive' then
 if v.lifecycle='archived' then return 'unavailable';end if;
 update public.assignments set lifecycle='archived',revision=revision+1 where id=p_id;
 elsif p_action='unpublish' then
 if v.lifecycle<>'published' or submitted then return 'unavailable';end if;
 update public.assignments set lifecycle='draft',revision=revision+1 where id=p_id;
 elsif p_action='publish' then
 if v.lifecycle<>'draft' or v.due_at<=clock_timestamp() or submitted then return 'unavailable';end if;
 if not exists(select 1 from public.batches b join public.courses c on c.id=b.course_id where b.id=v.batch_id and c.status='published') then return 'unavailable';end if;
 update public.assignments set lifecycle='published',revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.assignment_lifecycle_events(assignment_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.manage_assignment(uuid,integer,text,text,text,timestamptz,integer) from public,anon,authenticated;
-- Existing submission RPC must enforce lifecycle under the assignment row lock
-- before granting manage_assignment. Draft creation and grade release follow.
commit;

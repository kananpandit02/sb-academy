-- Candidate only: apply after advanced-question-storage.sql and advanced-question-management.sql.
-- Content edits create successor collections; prior questions and keys remain immutable.
begin;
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
commit;

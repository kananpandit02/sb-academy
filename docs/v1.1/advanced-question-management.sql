-- Candidate only; apply after advanced-question-storage.sql.
-- Existing question IDs remain stable. Content revisions will be separate immutable snapshots.
begin;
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
commit;

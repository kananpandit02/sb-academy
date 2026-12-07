-- Candidate: collection management, backward compatible with migration 016.
begin;
alter table private.educator_question_bank
 add column subject text not null default '' check(char_length(subject)<=120),
 add column chapter text not null default '' check(char_length(chapter)<=120),
 add column topic text not null default '' check(char_length(topic)<=120),
 add column difficulty text not null default 'mixed' check(difficulty in ('easy','medium','hard','mixed')),
 add column archived_at timestamptz,
 add column revision integer not null default 1 check(revision>0);
create index educator_question_bank_owner_idx on private.educator_question_bank(educator_id,id);
create table private.question_bank_audit(
 id bigint generated always as identity primary key,
 educator_id uuid not null references public.profiles(id),
 collection_id uuid not null references private.educator_question_bank(id),
 action text not null check(action in ('classify','archive','restore','duplicate')),
 previous_metadata jsonb,
 created_at timestamptz not null default now()
);
alter table private.question_bank_audit enable row level security;
revoke all on private.question_bank_audit from public,anon,authenticated;
-- List metadata without transmitting large answer-key payloads.
create function public.question_bank_catalog(p_after uuid default null,p_archived boolean default false)
returns table(id uuid,title text,subject text,chapter text,topic text,difficulty text,question_count integer,revision integer,archived_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 return query select b.id,b.title,b.subject,b.chapter,b.topic,b.difficulty,jsonb_array_length(b.questions),b.revision,b.archived_at
 from private.educator_question_bank b where b.educator_id=actor and (b.archived_at is not null)=p_archived and (p_after is null or b.id>p_after) order by b.id limit 51;
end $$;
create function public.manage_question_bank(p_id uuid,p_revision integer,p_action text,p_title text default null,p_subject text default null,p_chapter text default null,p_topic text default null,p_difficulty text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; b private.educator_question_bank%rowtype; target uuid;
begin
 actor:=private.require_academic_educator();
 -- Serialize owner writes with legacy collection creation to preserve the quota.
 perform 1 from public.profiles where id=actor for update;
 select * into b from private.educator_question_bank where id=p_id and educator_id=actor for update;
 if not found then return 'unavailable';end if;
 if p_revision is null or p_revision<>b.revision then return 'conflict';end if;
 if b.revision>=2147483647 then return 'unavailable';end if;
 if p_action in ('classify','duplicate') then
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_subject is null or char_length(trim(p_subject))>120 or p_chapter is null or char_length(trim(p_chapter))>120 or p_topic is null or char_length(trim(p_topic))>120 or p_difficulty is null or p_difficulty not in ('easy','medium','hard','mixed') then return 'invalid';end if;
 end if;
 target:=b.id;
 case p_action
 when 'classify' then
 if b.archived_at is not null then return 'unavailable';end if;
 update private.educator_question_bank set title=trim(p_title),subject=trim(p_subject),chapter=trim(p_chapter),topic=trim(p_topic),difficulty=p_difficulty,revision=revision+1 where id=b.id;
 when 'archive' then
 if b.archived_at is not null then return 'unavailable';end if;
 update private.educator_question_bank set archived_at=clock_timestamp(),revision=revision+1 where id=b.id;
 when 'restore' then
 if b.archived_at is null then return 'unavailable';end if;
 update private.educator_question_bank set archived_at=null,revision=revision+1 where id=b.id;
 when 'duplicate' then
 if (select count(*) from private.educator_question_bank where educator_id=actor)>=100 then return 'quota';end if;
 insert into private.educator_question_bank(educator_id,title,questions,subject,chapter,topic,difficulty) values(actor,trim(p_title),b.questions,trim(p_subject),trim(p_chapter),trim(p_topic),p_difficulty) returning id into target;
 else return 'invalid';
 end case;
 insert into private.question_bank_audit(educator_id,collection_id,action,previous_metadata) values(actor,target,p_action,jsonb_build_object('source_id',b.id,'title',b.title,'subject',b.subject,'chapter',b.chapter,'topic',b.topic,'difficulty',b.difficulty,'revision',b.revision,'archived_at',b.archived_at));
 return 'updated';
end $$;
-- Legacy builder must not load archived sets; still educator-owned and MFA checked.
create or replace function public.list_question_bank() returns table(id uuid,title text,questions jsonb)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 return query select b.id,b.title,b.questions from private.educator_question_bank b where b.educator_id=actor and b.archived_at is null order by b.created_at desc limit 100;
end $$;
revoke all on function public.question_bank_catalog(uuid,boolean),public.manage_question_bank(uuid,integer,text,text,text,text,text,text) from public,anon,authenticated;
-- New RPC grants only at verified pilot activation. Existing list RPC retains its prior ACL.
-- Collection edits affect metadata only; question content edits use a subsequent versioned contract.
commit;

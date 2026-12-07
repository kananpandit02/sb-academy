-- Isolated V2 authoring storage. Do not attach to legacy integer-mark exam engine.
-- Candidate only; no API grants or production activation.
begin;
create table private.advanced_question_sets(
 id uuid primary key default gen_random_uuid(),
 educator_id uuid not null references public.profiles(id),
 title text not null check(char_length(trim(title)) between 1 and 200),
 revision integer not null default 1 check(revision>0),
 archived_at timestamptz,
 created_at timestamptz not null default now()
);
create table private.advanced_questions(
 id uuid primary key default gen_random_uuid(),
 set_id uuid not null references private.advanced_question_sets(id),
 position integer not null check(position between 1 and 100),
 kind text not null check(kind in ('single','multiple','boolean','numeric','blank','matching','written')),
 prompt text not null check(char_length(trim(prompt)) between 1 and 5000),
 marks numeric(5,2) not null check(marks between 0.01 and 100),
 negative_marks numeric(5,2) not null default 0 check(negative_marks between 0 and marks),
 options jsonb,
 right_options jsonb,
 partial_credit boolean not null default false,
 math boolean not null default false,
 unique(set_id,position),
 check(not partial_credit or kind in ('multiple','matching')),
 check(kind<>'written' or negative_marks=0),
 check(case when kind in ('single','multiple','matching') then options is not null and jsonb_typeof(options)='array' else options is null end),
 check(case when kind='matching' then right_options is not null and jsonb_typeof(right_options)='array' else right_options is null end)
);
create table private.advanced_question_keys(
 question_id uuid primary key references private.advanced_questions(id),
 answer_key jsonb not null
);
alter table private.advanced_question_sets enable row level security;
alter table private.advanced_questions enable row level security;
alter table private.advanced_question_keys enable row level security;
revoke all on private.advanced_question_sets,private.advanced_questions,private.advanced_question_keys from public,anon,authenticated;
create index advanced_question_sets_owner on private.advanced_question_sets(educator_id,id);
-- Validate textual options, including uniqueness after trimming.
create function private.valid_advanced_options(v jsonb,minimum integer,maximum integer)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between minimum and maximum then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where jsonb_typeof(x)<>'string' or char_length(trim(x#>>'{}')) not between 1 and 1000) then return false;end if;
 return (select count(distinct normalize(trim(x#>>'{}'))) from jsonb_array_elements(v) x)=jsonb_array_length(v);
end $$;
create function private.valid_advanced_indices(v jsonb,n integer,minimum integer,maximum integer)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between minimum and maximum then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where jsonb_typeof(x)<>'number' or (x#>>'{}') !~ '^[0-9]{1,2}$') then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where (x#>>'{}')::integer>=n) then return false;end if;
 return (select count(distinct x) from jsonb_array_elements(v) x)=jsonb_array_length(v);
end $$;
create function public.create_advanced_question_set(p_title text,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; sid uuid; qid uuid; q jsonb; k jsonb; o jsonb; r jsonb; typ text; m numeric; neg numeric; n integer; pos integer:=0; partial boolean; math_flag boolean;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'Invalid collection' using errcode='22023';end if;
 if jsonb_array_length(p_questions) not between 1 and 100 or octet_length(p_questions::text)>1000000 then raise exception 'Collection limit' using errcode='22023';end if;
 perform 1 from public.profiles where id=actor for update;
 if (select count(*) from private.advanced_question_sets where educator_id=actor)>=100 then raise exception 'Collection quota';end if;
 insert into private.advanced_question_sets(educator_id,title) values(actor,trim(p_title)) returning id into sid;
 for q in select value from jsonb_array_elements(p_questions) loop
 pos:=pos+1;typ:=q->>'kind';k:=q->'answerKey';o:=q->'options';r:=null;
 if jsonb_typeof(q) is distinct from 'object' or q->'version' is distinct from '1'::jsonb or typ is null or typ not in ('single','multiple','boolean','numeric','blank','matching','written') or jsonb_typeof(q->'prompt') is distinct from 'string' or char_length(trim(q->>'prompt')) not between 1 and 5000 or jsonb_typeof(q->'marks') is distinct from 'number' or jsonb_typeof(q->'negativeMarks') is distinct from 'number' then raise exception 'Invalid question %',pos using errcode='22023';end if;
 m:=(q->>'marks')::numeric;neg:=(q->>'negativeMarks')::numeric;
 if m not between 0.01 and 100 or neg not between 0 and m or m<>round(m,2) or neg<>round(neg,2) then raise exception 'Invalid marks %',pos using errcode='22023';end if;
 if (q?'partialCredit' and jsonb_typeof(q->'partialCredit')<>'boolean') or (q?'math' and jsonb_typeof(q->'math')<>'boolean') then raise exception 'Invalid flags %',pos using errcode='22023';end if;
 partial:=coalesce((q->>'partialCredit')::boolean,false);math_flag:=coalesce((q->>'math')::boolean,false);
 if q?'partialCredit' and typ not in ('multiple','matching') then raise exception 'Invalid partial credit %',pos using errcode='22023';end if;
 if typ in ('single','multiple','matching') then
 if not private.valid_advanced_options(o,2,case when typ='matching' then 10 else 8 end) then raise exception 'Invalid options %',pos using errcode='22023';end if;
 n:=jsonb_array_length(o);
 elsif o is not null then raise exception 'Unexpected options %',pos using errcode='22023';end if;
 case typ
 when 'single' then
 if not private.valid_advanced_indices(jsonb_build_array(k),n,1,1) then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'multiple' then
 if not private.valid_advanced_indices(k,n,2,n) then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'boolean' then
 if jsonb_typeof(k) is distinct from 'boolean' then raise exception 'Invalid key %',pos using errcode='22023';end if;
 when 'numeric' then
 if jsonb_typeof(k) is distinct from 'object' or jsonb_typeof(k->'value') is distinct from 'number' or jsonb_typeof(k->'tolerance') is distinct from 'number' then raise exception 'Invalid numeric key %',pos using errcode='22023';end if;
 if abs((k->>'value')::numeric)>1e15 or (k->>'tolerance')::numeric not between 0 and 1e15 then raise exception 'Invalid numeric range %',pos using errcode='22023';end if;
 k:=jsonb_build_object('value',k->'value','tolerance',k->'tolerance');
 when 'blank' then
 if not private.valid_advanced_options(k,1,20) then raise exception 'Invalid accepted answers %',pos using errcode='22023';end if;
 when 'matching' then
 r:=k->'right';
 if not private.valid_advanced_options(r,n,n) or not private.valid_advanced_indices(k->'pairs',n,n,n) then raise exception 'Invalid matching key %',pos using errcode='22023';end if;
 k:=k->'pairs';
 when 'written' then
 if (k is not null and k<>'null'::jsonb) or neg<>0 then raise exception 'Invalid written key %',pos using errcode='22023';end if;
 k:='null'::jsonb;
 end case;
 insert into private.advanced_questions(set_id,position,kind,prompt,marks,negative_marks,options,right_options,partial_credit,math)
 values(sid,pos,typ,trim(q->>'prompt'),m,neg,o,r,partial,math_flag) returning id into qid;
 insert into private.advanced_question_keys(question_id,answer_key) values(qid,k);
 end loop;
 return sid;
end $$;
revoke all on function private.valid_advanced_options(jsonb,integer,integer),private.valid_advanced_indices(jsonb,integer,integer,integer),public.create_advanced_question_set(text,jsonb) from public,anon,authenticated;
-- Future authorized read/edit RPCs and immutable exam snapshots are separate.
-- No student-facing API, no changes to legacy assessment tables or score RPCs.
commit;

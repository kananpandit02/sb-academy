begin;
create table private.educator_question_bank(
 id uuid primary key default gen_random_uuid(),
 educator_id uuid not null references public.profiles(id),
 questions jsonb not null,
 title text not null check(char_length(title) between 1 and 200),
 created_at timestamptz not null default now()
);
alter table private.educator_question_bank enable row level security;
revoke all on private.educator_question_bank from public,anon,authenticated;
create function public.save_question_bank(p_title text,p_questions jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; v uuid; q jsonb; opts jsonb; correct integer;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_questions is null or jsonb_typeof(p_questions)<>'array' or octet_length(p_questions::text)>1000000 then raise exception 'Invalid question bank'; end if;
 if jsonb_array_length(p_questions) not between 1 and 100 then raise exception 'Invalid question count'; end if;
 perform 1 from public.profiles where id=actor for update;
 if (select count(*) from private.educator_question_bank where educator_id=actor)>=100 then raise exception 'Question bank limit reached'; end if;
 for q in select value from jsonb_array_elements(p_questions) loop
  opts:=q->'options'; correct:=(q->>'correct')::integer;
  if jsonb_typeof(q->'prompt') is distinct from 'string' or char_length(trim(q->>'prompt')) not between 1 and 5000 or jsonb_typeof(q->'marks') is distinct from 'number' or (q->>'marks')::integer not between 1 and 100 or jsonb_typeof(opts) is distinct from 'array' then raise exception 'Invalid question'; end if;
  if jsonb_array_length(opts) not in (0,4) or (jsonb_array_length(opts)=4 and (correct is null or correct not between 0 and 3)) or (jsonb_array_length(opts)=0 and correct is not null) then raise exception 'Invalid key'; end if;
  if exists(select 1 from jsonb_array_elements(opts) x where jsonb_typeof(x)<>'string' or char_length(trim(x#>>'{}')) not between 1 and 1000) then raise exception 'Invalid option'; end if;
 end loop;
 insert into private.educator_question_bank(educator_id,title,questions) values(actor,trim(p_title),p_questions) returning id into v; return v;
end $$;
create function public.list_question_bank() returns table(id uuid,title text,questions jsonb)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 return query select b.id,b.title,b.questions from private.educator_question_bank b where b.educator_id=actor order by b.created_at desc limit 100;
end $$;
revoke all on function public.save_question_bank(text,jsonb),public.list_question_bank() from public,anon,authenticated;
grant execute on function public.save_question_bank(text,jsonb),public.list_question_bank() to authenticated;
commit;

-- Candidate only; requires advanced-exam-autosave.sql.
-- All evaluation uses private immutable snapshots. No score is returned to a student here.
begin;
create function private.score_advanced_exam_answer(p_kind text,p_options jsonb,p_key jsonb,p_answer jsonb,p_marks numeric,p_negative numeric,p_partial boolean)
returns numeric language plpgsql immutable set search_path='' as $$
declare fraction numeric:=0; hits integer; wrong integer; n integer; k integer; chosen integer;
begin
 if p_answer is null or p_answer='null'::jsonb then return 0;end if;
 if private.valid_advanced_exam_answer(p_kind,p_options,p_answer) is distinct from true then raise exception 'Invalid stored answer' using errcode='22023';end if;
 if jsonb_typeof(p_answer)='string' and (p_answer#>>'{}') ~ '^[[:space:]]*$' then return 0;end if;
 if p_kind='written' then return null;end if;
 case p_kind
 when 'single','boolean' then fraction:=case when p_answer=p_key then 1 else 0 end;
 when 'numeric' then
 -- Decimal comparison is authoritative; no floating-point tolerance expansion.
 fraction:=case when abs((p_answer#>>'{}')::numeric-(p_key->>'value')::numeric)<=(p_key->>'tolerance')::numeric then 1 else 0 end;
 when 'blank' then
 fraction:=case when exists(select 1 from jsonb_array_elements_text(p_key) x where normalize(regexp_replace(x,'^[[:space:]]+|[[:space:]]+$','','g'))=normalize(regexp_replace(p_answer#>>'{}','^[[:space:]]+|[[:space:]]+$','','g'))) then 1 else 0 end;
 when 'multiple' then
 n:=jsonb_array_length(p_options);k:=jsonb_array_length(p_key);chosen:=jsonb_array_length(p_answer);
 if chosen=0 then return 0;end if;
 select count(*) into hits from jsonb_array_elements(p_answer) a(value) where exists(select 1 from jsonb_array_elements(p_key) b(value) where b.value=a.value);
 wrong:=chosen-hits;
 if hits=k and wrong=0 then fraction:=1;
 elsif p_partial then fraction:=greatest(0,hits::numeric/k-case when n>k then wrong::numeric/(n-k) else 0 end);
 end if;
 when 'matching' then
 n:=jsonb_array_length(p_key);
 select count(*) filter(where a.value<>'null'::jsonb),count(*) filter(where a.value=b.value) into chosen,hits
 from jsonb_array_elements(p_answer) with ordinality a(value,i) join jsonb_array_elements(p_key) with ordinality b(value,i) on a.i=b.i;
 if chosen=0 then return 0;end if;
 if hits=n then fraction:=1;elsif p_partial then fraction:=hits::numeric/n;end if;
 else raise exception 'Unknown question type' using errcode='22023';
 end case;
 return case when fraction>0 then round(least(1,fraction)*p_marks,2) else -p_negative end;
end $$;
-- Finalize only while holding the attempt lock. Reusable by educator expiry processing later.
create function private.finalize_advanced_attempt(p_attempt uuid)
returns void language plpgsql set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; e private.advanced_exams%rowtype; q record; a jsonb; m numeric; total numeric; pending integer:=0; n integer:=0;
begin
 select * into strict t from private.advanced_exam_attempts where id=p_attempt for update;
 if t.submitted_at is not null then return;end if;
 select * into strict e from private.advanced_exams where id=t.exam_id;
 total:=0;
 for q in select x.*,k.answer_key from private.advanced_exam_questions x join private.advanced_exam_keys k on k.question_id=x.id where x.exam_id=t.exam_id order by x.position loop
 n:=n+1;
 select answer into a from private.advanced_exam_answers where attempt_id=t.id and question_id=q.id;
 a:=coalesce(a,'null'::jsonb);
 m:=private.score_advanced_exam_answer(q.kind,q.options,q.answer_key,a,q.marks,q.negative_marks,q.partial_credit);
 if m is null then pending:=pending+1;else total:=total+m;end if;
 insert into private.advanced_exam_answers(attempt_id,exam_id,question_id,answer,marks)
 values(t.id,t.exam_id,q.id,a,m) on conflict(attempt_id,question_id) do update set marks=excluded.marks;
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_exam_questions where exam_id=t.exam_id) then raise exception 'Incomplete exam snapshot';end if;
 update private.advanced_exam_attempts set submitted_at=clock_timestamp(),score=case when pending>0 then null when e.floor_at_zero then greatest(0,total) else total end where id=t.id;
end $$;
create function public.submit_advanced_exam(p_attempt uuid,p_revision integer,p_answers jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; saved jsonb;
begin
 if auth.uid() is null then raise exception 'Not authorized' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found or not private.can_access_advanced_free_exam(t.exam_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if t.submitted_at is not null then return jsonb_build_object('status','submitted');end if;
 if clock_timestamp()<t.deadline then
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if p_answers is not null then
 saved:=public.save_advanced_exam_answers(t.id,p_revision,p_answers);
 if saved->>'status' not in ('saved','expired') then return saved;end if;
 end if;
 end if;
 -- After expiry only previously saved responses count. Finalization and scoring are atomic.
 perform private.finalize_advanced_attempt(t.id);
 return jsonb_build_object('status','submitted');
end $$;
revoke all on function private.score_advanced_exam_answer(text,jsonb,jsonb,jsonb,numeric,numeric,boolean),private.finalize_advanced_attempt(uuid),public.submit_advanced_exam(uuid,integer,jsonb) from public,anon,authenticated;
-- Before activation: align JS reference scorer with exact decimal numeric boundaries and
-- PostgreSQL whitespace/rounding; add parity tests, manual grade/release, session guards.
-- No student grants, score disclosure or published result changes in this candidate.
commit;

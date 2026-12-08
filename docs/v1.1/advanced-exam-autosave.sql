-- Candidate only; requires advanced-exam-attempts.sql.
-- JSON null clears a response. Missing keys leave existing responses unchanged.
begin;
create function private.valid_advanced_exam_answer(p_kind text,p_options jsonb,p_answer jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare n integer; item jsonb; chosen integer[]:=array[]::integer[]; v integer;
begin
 if p_answer is null then return false;end if;
 if p_answer='null'::jsonb then return true;end if;
 case p_kind
 when 'single' then
 if jsonb_typeof(p_answer)<>'number' or (p_answer#>>'{}') !~ '^[0-9]{1,2}$' then return false;end if;
 return (p_answer#>>'{}')::integer<jsonb_array_length(p_options);
 when 'multiple' then
 return private.valid_advanced_indices(p_answer,jsonb_array_length(p_options),0,jsonb_array_length(p_options));
 when 'boolean' then return jsonb_typeof(p_answer)='boolean';
 when 'numeric' then
 if jsonb_typeof(p_answer)<>'number' then return false;end if;
 return abs((p_answer#>>'{}')::numeric)<=1e15;
 when 'blank' then return jsonb_typeof(p_answer)='string' and char_length(p_answer#>>'{}')<=1000;
 when 'written' then return jsonb_typeof(p_answer)='string' and char_length(p_answer#>>'{}')<=20000;
 when 'matching' then
 if jsonb_typeof(p_answer)<>'array' then return false;end if;
 n:=jsonb_array_length(p_options);
 if jsonb_array_length(p_answer)<>n then return false;end if;
 for item in select value from jsonb_array_elements(p_answer) loop
 if item='null'::jsonb then continue;end if;
 if jsonb_typeof(item)<>'number' or (item#>>'{}') !~ '^[0-9]{1,2}$' then return false;end if;
 v:=(item#>>'{}')::integer;
 if v>=n or v=any(chosen) then return false;end if;
 chosen:=array_append(chosen,v);
 end loop;
 return true;
 else return false;
 end case;
end $$;
create function public.save_advanced_exam_answers(p_attempt uuid,p_revision integer,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype; q record; item record; stamp timestamptz; changed boolean:=false;
begin
 if auth.uid() is null then raise exception 'Not authorized' using errcode='42501';end if;
 select * into t from private.advanced_exam_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found or not private.can_access_advanced_free_exam(t.exam_id) then raise exception 'Not authorized' using errcode='42501';end if;
 stamp:=clock_timestamp();
 if t.submitted_at is not null then return jsonb_build_object('status','submitted');end if;
 if stamp>=t.deadline then return jsonb_build_object('status','expired','server_now',stamp);end if;
 if p_revision is distinct from t.revision then return jsonb_build_object('status','conflict','revision',t.revision);end if;
 if t.revision>=2147483647 then return jsonb_build_object('status','unavailable');end if;
 if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text)>1000000 then return jsonb_build_object('status','invalid');end if;
 if (select count(*) from jsonb_each(p_answers))>100 then return jsonb_build_object('status','invalid');end if;
 -- Validate the entire patch before any write; reject foreign/unknown question IDs.
 for item in select key,value from jsonb_each(p_answers) loop
 if item.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','invalid');end if;
 select id,kind,options into q from private.advanced_exam_questions where id=item.key::uuid and exam_id=t.exam_id;
 if not found or private.valid_advanced_exam_answer(q.kind,q.options,item.value) is distinct from true then return jsonb_build_object('status','invalid');end if;
 end loop;
 -- Recheck deadline after validation. Late patches never overwrite saved answers.
 stamp:=clock_timestamp();
 if stamp>=t.deadline then return jsonb_build_object('status','expired','server_now',stamp);end if;
 for item in select key,value from jsonb_each(p_answers) loop
 if item.value='null'::jsonb then
 delete from private.advanced_exam_answers where attempt_id=t.id and question_id=item.key::uuid;
 if found then changed:=true;end if;
 else
 insert into private.advanced_exam_answers(attempt_id,exam_id,question_id,answer,updated_at)
 values(t.id,t.exam_id,item.key::uuid,item.value,stamp)
 on conflict(attempt_id,question_id) do update set answer=excluded.answer,updated_at=excluded.updated_at
 where private.advanced_exam_answers.answer is distinct from excluded.answer;
 if found then changed:=true;end if;
 end if;
 end loop;
 if changed then update private.advanced_exam_attempts set revision=revision+1 where id=t.id returning revision into t.revision;end if;
 return jsonb_build_object('status','saved','revision',t.revision,'server_now',stamp,'deadline',t.deadline);
end $$;
revoke all on function private.valid_advanced_exam_answer(text,jsonb,jsonb),public.save_advanced_exam_answers(uuid,integer,jsonb) from public,anon,authenticated;
-- No scoring, expiry finalization, or API grants in this candidate.
-- Before activation: enforce admitted session on all exam RPCs; test numeric and Unicode
-- boundaries, invalid whole-patch rollback, competing revisions, late writes and clear/retry.
commit;

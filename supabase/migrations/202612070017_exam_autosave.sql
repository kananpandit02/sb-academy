begin;
create function public.save_assessment_answers(p_attempt uuid,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; b uuid; q record; v text;
begin
 select * into t from public.assessment_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select batch_id into b from public.assessments where id=t.assessment_id;
 if not private.assessment_student(b) then raise exception 'Not authorized' using errcode='42501'; end if;
 if t.submitted_at is not null or clock_timestamp()>=t.deadline then return false; end if;
 if p_answers is null or jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>1100000 then raise exception 'Invalid answers'; end if;
 for q in select id from public.assessment_questions where assessment_id=t.assessment_id loop
 if p_answers ? q.id::text then
 v:=p_answers->>q.id::text;
 if v is null or char_length(v)>10000 then raise exception 'Invalid answer'; end if;
 insert into public.assessment_answers(attempt_id,question_id,answer,marks) values(t.id,q.id,v,null) on conflict(attempt_id,question_id) do update set answer=excluded.answer;
 end if;
 end loop;
 return true;
end $$;
revoke all on function public.save_assessment_answers(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_assessment_answers(uuid,jsonb) to authenticated;
create or replace function public.submit_assessment(p_attempt uuid,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; b uuid; q record; answer text;
begin
 select * into t from public.assessment_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select batch_id into b from public.assessments where id=t.assessment_id;
 if not private.assessment_student(b) then raise exception 'Not authorized' using errcode='42501'; end if;
 if t.submitted_at is not null then return true; end if;
 if clock_timestamp()>=t.deadline then p_answers:=null; end if;
 if p_answers is not null and (jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>1100000) then raise exception 'Invalid answers'; end if;
 for q in select aq.id,aq.marks,k.correct_index from public.assessment_questions aq join private.assessment_keys k on k.question_id=aq.id where aq.assessment_id=t.assessment_id loop
 answer:=case when p_answers is null then coalesce((select aa.answer from public.assessment_answers aa where aa.attempt_id=t.id and aa.question_id=q.id),'') else coalesce(p_answers->>q.id::text,'') end;
 insert into public.assessment_answers(attempt_id,question_id,answer,marks) values(t.id,q.id,answer,case when q.correct_index is null then null when answer=q.correct_index::text then q.marks else 0 end) on conflict(attempt_id,question_id) do update set answer=excluded.answer,marks=excluded.marks;
 end loop;
 update public.assessment_attempts set submitted_at=clock_timestamp(),score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_submit',t.id);return true;
end $$;

commit;

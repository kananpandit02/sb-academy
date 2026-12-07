begin;
create table public.test_series(id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.batches(id),title text not null check(char_length(title) between 1 and 200));
create table public.assessments(id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.batches(id),series_id uuid references public.test_series(id),title text not null check(char_length(title) between 1 and 200),duration_minutes integer not null check(duration_minutes between 1 and 240),opens_at timestamptz not null,closes_at timestamptz not null check(closes_at>opens_at),published boolean not null default false,created_by uuid not null references public.profiles(id));
create table public.assessment_questions(id uuid primary key default gen_random_uuid(),assessment_id uuid not null references public.assessments(id),position integer not null,prompt text not null check(char_length(prompt) between 1 and 5000),options jsonb not null,marks integer not null check(marks between 1 and 100),unique(assessment_id,position));
create table private.assessment_keys(question_id uuid primary key references public.assessment_questions(id),correct_index integer check(correct_index between 0 and 3));
create table public.assessment_attempts(id uuid primary key default gen_random_uuid(),assessment_id uuid not null references public.assessments(id),student_id uuid not null references public.profiles(id),deadline timestamptz not null,submitted_at timestamptz,score integer,unique(assessment_id,student_id));
create table public.assessment_answers(attempt_id uuid not null references public.assessment_attempts(id),question_id uuid not null references public.assessment_questions(id),answer text not null check(char_length(answer)<=10000),marks integer,primary key(attempt_id,question_id));
create function private.assessment_teacher(p_batch uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join public.course_educators ce on ce.educator_id=p.id join public.batches b on b.course_id=ce.course_id where p.id=auth.uid() and p.role='educator' and p.status='active' and auth.jwt()->>'aal'='aal2' and b.id=p_batch)
$$;
create function private.assessment_student(p_batch uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join public.enrollments e on e.student_id=p.id where p.id=auth.uid() and p.role='student' and p.status='active' and e.batch_id=p_batch and e.status='approved')
$$;
revoke all on function private.assessment_teacher(uuid),private.assessment_student(uuid) from public,anon,authenticated;
grant execute on function private.assessment_teacher(uuid),private.assessment_student(uuid) to authenticated;
alter table public.test_series enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;
alter table private.assessment_keys enable row level security;
revoke all on public.test_series,public.assessments,public.assessment_questions,public.assessment_attempts,public.assessment_answers,private.assessment_keys from public,anon,authenticated;
grant select on public.test_series,public.assessments,public.assessment_questions,public.assessment_attempts,public.assessment_answers to authenticated;
create policy series_read on public.test_series for select to authenticated using(private.assessment_teacher(batch_id) or private.assessment_student(batch_id));
create policy assessments_read on public.assessments for select to authenticated using(private.assessment_teacher(batch_id) or (published and private.assessment_student(batch_id)));
create policy attempts_read on public.assessment_attempts for select to authenticated using(exists(select 1 from public.assessments a where a.id=assessment_id and (private.assessment_teacher(a.batch_id) or (student_id=auth.uid() and private.assessment_student(a.batch_id)))));
create policy questions_read on public.assessment_questions for select to authenticated using(exists(select 1 from public.assessments a where a.id=assessment_id and (private.assessment_teacher(a.batch_id) or (private.assessment_student(a.batch_id) and exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id and t.student_id=auth.uid())))));
create policy answers_read on public.assessment_answers for select to authenticated using(exists(select 1 from public.assessment_attempts t where t.id=attempt_id));
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create','material_upload','announcement_publish','assignment_create','assignment_submit','assignment_grade','assessment_create','assessment_publish','assessment_start','assessment_submit','assessment_grade','series_create'));
create function public.create_test_series(p_batch uuid,p_title text) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid; actor uuid;
begin
 actor:=private.require_academic_educator();
 if not private.assessment_teacher(p_batch) then raise exception 'Not authorized' using errcode='42501'; end if;
 insert into public.test_series(batch_id,title) values(p_batch,trim(p_title)) returning id into v;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'series_create',v); return v;
end $$;
create function public.create_assessment(p_batch uuid,p_series uuid,p_title text,p_duration integer,p_open timestamptz,p_close timestamptz,p_questions jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid; q jsonb; k uuid; n integer:=0; actor uuid; correct integer; opts jsonb;
begin
 actor:=private.require_academic_educator();
 if not private.assessment_teacher(p_batch) then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_series is not null and not exists(select 1 from public.test_series where id=p_series and batch_id=p_batch) then raise exception 'Invalid series'; end if;
 if p_questions is null or jsonb_typeof(p_questions)<>'array' or jsonb_array_length(p_questions) not between 1 and 100 or octet_length(p_questions::text)>1000000 then raise exception 'Invalid questions'; end if;
 insert into public.assessments(batch_id,series_id,title,duration_minutes,opens_at,closes_at,created_by) values(p_batch,p_series,trim(p_title),p_duration,p_open,p_close,actor) returning id into v;
 for q in select value from jsonb_array_elements(p_questions) loop
 n:=n+1; opts:=q->'options'; correct:=(q->>'correct')::integer;
 if opts is null or jsonb_typeof(opts)<>'array' then raise exception 'Invalid options'; end if;
 if jsonb_array_length(opts) not in (0,4) or (jsonb_array_length(opts)=4 and (correct is null or correct not between 0 and 3)) or (jsonb_array_length(opts)=0 and correct is not null) then raise exception 'Invalid key'; end if;
 if exists(select 1 from jsonb_array_elements(opts) x where jsonb_typeof(x)<>'string' or char_length(trim(x#>>'{}')) not between 1 and 1000) then raise exception 'Invalid option'; end if;
 insert into public.assessment_questions(assessment_id,position,prompt,options,marks) values(v,n,trim(q->>'prompt'),opts,(q->>'marks')::integer) returning id into k;
 insert into private.assessment_keys(question_id,correct_index) values(k,correct);
 end loop;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assessment_create',v); return v;
end $$;
create function public.publish_assessment(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 update public.assessments set published=true where id=p_id and not published and closes_at>clock_timestamp() and private.assessment_teacher(batch_id);
 if not found then return false; end if;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assessment_publish',p_id);return true;
end $$;
create function public.start_assessment(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; v uuid;
begin
 select * into a from public.assessments where id=p_id and published for share;
 if not found or not private.assessment_student(a.batch_id) then raise exception 'Not authorized' using errcode='42501'; end if;
 select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid();
 if v is not null then return v; end if;
 if clock_timestamp()<a.opens_at or clock_timestamp()>=a.closes_at then raise exception 'Exam unavailable'; end if;
 insert into public.assessment_attempts(assessment_id,student_id,deadline) values(p_id,auth.uid(),least(a.closes_at,clock_timestamp()+make_interval(mins=>a.duration_minutes))) on conflict do nothing returning id into v;
 if v is null then select id into v from public.assessment_attempts where assessment_id=p_id and student_id=auth.uid(); else insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_start',v); end if; return v;
end $$;
create function public.submit_assessment(p_attempt uuid,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; b uuid; q record; answer text;
begin
 select * into t from public.assessment_attempts where id=p_attempt and student_id=auth.uid() for update;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select batch_id into b from public.assessments where id=t.assessment_id;
 if not private.assessment_student(b) then raise exception 'Not authorized' using errcode='42501'; end if;
 if t.submitted_at is not null then return true; end if;
 if clock_timestamp()>=t.deadline then raise exception 'Deadline passed'; end if;
 if p_answers is null or jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>1100000 then raise exception 'Invalid answers'; end if;
 for q in select aq.id,aq.marks,k.correct_index from public.assessment_questions aq join private.assessment_keys k on k.question_id=aq.id where aq.assessment_id=t.assessment_id loop
 answer:=coalesce(p_answers->>q.id::text,'');
 insert into public.assessment_answers(attempt_id,question_id,answer,marks) values(t.id,q.id,answer,case when q.correct_index is null then null when answer=q.correct_index::text then q.marks else 0 end);
 end loop;
 update public.assessment_attempts set submitted_at=clock_timestamp(),score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(auth.uid(),'assessment_submit',t.id);return true;
end $$;
create function public.grade_assessment_answer(p_attempt uuid,p_question uuid,p_marks integer) returns boolean language plpgsql security definer set search_path='' as $$
declare t public.assessment_attempts%rowtype; maximum integer; actor uuid;
begin
 actor:=private.require_academic_educator();
 select x.* into t from public.assessment_attempts x join public.assessments a on a.id=x.assessment_id where x.id=p_attempt and x.submitted_at is not null and private.assessment_teacher(a.batch_id) for update of x;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select q.marks into maximum from public.assessment_questions q join private.assessment_keys k on k.question_id=q.id where q.id=p_question and q.assessment_id=t.assessment_id and k.correct_index is null;
 if not found or p_marks is null or p_marks not between 0 and maximum then raise exception 'Invalid grade'; end if;
 update public.assessment_answers set marks=p_marks where attempt_id=t.id and question_id=p_question;
 if not found then return false; end if;
 update public.assessment_attempts set score=case when exists(select 1 from public.assessment_answers where attempt_id=t.id and marks is null) then null else (select sum(marks) from public.assessment_answers where attempt_id=t.id) end where id=t.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'assessment_grade',t.id);return true;
end $$;
revoke all on function public.create_test_series(uuid,text),public.create_assessment(uuid,uuid,text,integer,timestamptz,timestamptz,jsonb),public.publish_assessment(uuid),public.start_assessment(uuid),public.submit_assessment(uuid,jsonb),public.grade_assessment_answer(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.create_test_series(uuid,text),public.create_assessment(uuid,uuid,text,integer,timestamptz,timestamptz,jsonb),public.publish_assessment(uuid),public.start_assessment(uuid),public.submit_assessment(uuid,jsonb),public.grade_assessment_answer(uuid,uuid,integer) to authenticated;
commit;

create or replace function public.create_advanced_question_set(p_title text,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; sid uuid; qid uuid; q jsonb; k jsonb; o jsonb; r jsonb; typ text; m numeric; neg numeric; n integer; pos integer:=0; partial boolean; math_flag boolean;
begin
 perform private.exam_auth_session();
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
create or replace function public.create_advanced_exam_draft(p_batch uuid,p_series uuid,p_set uuid,p_source_revision integer,p_title text,p_open timestamptz,p_close timestamptz,p_duration integer,p_negative boolean default false,p_floor boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; source private.advanced_question_sets%rowtype; eid uuid; q record; qid uuid; n integer:=0;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_open is null or p_close is null or not isfinite(p_open) or not isfinite(p_close) or p_duration is null or p_duration not between 1 and 240 or p_open<=clock_timestamp() or p_close<p_open+make_interval(mins=>p_duration) or p_negative is null or p_floor is null then raise exception 'Invalid exam schedule or settings' using errcode='22023';end if;
 -- Batch then series then collection lock order for new exam authoring.
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if p_series is not null then
 perform 1 from public.test_series s where s.id=p_series and s.batch_id=p_batch and s.lifecycle in ('draft','published') and s.access_model='free' for share;
 if not found then raise exception 'Series unavailable' using errcode='42501';end if;
 end if;
 select * into source from private.advanced_question_sets where id=p_set and educator_id=actor and archived_at is null for share;
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;
 if source.revision is distinct from p_source_revision then raise exception 'Collection changed' using errcode='40001';end if;
 if (select count(*) from private.advanced_exams where batch_id=p_batch)>=200 then raise exception 'Batch exam quota';end if;
 insert into private.advanced_exams(batch_id,series_id,source_set_id,source_revision,created_by,title,opens_at,closes_at,duration_minutes,negative_marking,floor_at_zero)
 values(p_batch,p_series,source.id,source.revision,actor,trim(p_title),p_open,p_close,p_duration,p_negative,p_floor) returning id into eid;
 for q in select aq.*,k.answer_key from private.advanced_questions aq join private.advanced_question_keys k on k.question_id=aq.id where aq.set_id=source.id order by aq.position loop
 n:=n+1;
 insert into private.advanced_exam_questions(exam_id,source_question_id,position,kind,prompt,marks,negative_marks,options,right_options,partial_credit,math)
 values(eid,q.id,q.position,q.kind,q.prompt,q.marks,case when p_negative then q.negative_marks else 0 end,q.options,q.right_options,q.partial_credit,q.math) returning id into qid;
 insert into private.advanced_exam_keys(question_id,answer_key) values(qid,q.answer_key);
 end loop;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_questions where set_id=source.id) then raise exception 'Incomplete collection' using errcode='22023';end if;
 insert into private.advanced_exam_audit(exam_id,actor_id,action) values(eid,actor,'create');
 return eid;
end $$;
create or replace function public.manage_advanced_exam_draft(p_id uuid,p_revision integer,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; e private.advanced_exams%rowtype; bid uuid; sid uuid; n bigint;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 select x.batch_id,x.series_id into bid,sid from private.advanced_exams x where x.id=p_id;
 if not found then return 'unavailable';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=bid and ce.educator_id=actor for update of b for share of ce;
 if not found then return 'unavailable';end if;
 if sid is not null then
 perform 1 from public.test_series s where s.id=sid and s.batch_id=bid and s.lifecycle in ('draft','published') and s.access_model='free' for share;
 if not found then return 'unavailable';end if;
 end if;
 select * into e from private.advanced_exams where id=p_id and batch_id=bid for update;
 if not found or e.series_id is distinct from sid then return 'unavailable';end if;
 if e.revision is distinct from p_revision then return 'conflict';end if;
 if e.lifecycle<>'draft' or e.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'publish' then
 -- No student-facing access granted by this candidate. Publication is a metadata transition.
 if e.access_model<>'free' or e.opens_at<=clock_timestamp() then return 'invalid';end if;
 select count(*) into n from private.advanced_exam_questions q join private.advanced_exam_keys k on k.question_id=q.id where q.exam_id=e.id;
 if n not between 1 and 100 or n<>(select count(*) from private.advanced_exam_questions q where q.exam_id=e.id) then return 'invalid';end if;
 update private.advanced_exams set lifecycle='published',revision=revision+1 where id=e.id;
 when 'archive' then
 update private.advanced_exams set lifecycle='archived',revision=revision+1 where id=e.id;
 else return 'invalid';
 end case;
 insert into private.advanced_exam_audit(exam_id,actor_id,action) values(e.id,actor,p_action);
 return 'updated';
end $$;
create or replace function public.advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,batch_id uuid,series_id uuid,title text,lifecycle text,revision integer,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,question_count bigint,total_marks numeric,negative_marking boolean,floor_at_zero boolean)
language plpgsql security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 perform private.require_academic_educator();
 return query select e.id,e.batch_id,e.series_id,e.title,e.lifecycle,e.revision,e.opens_at,e.closes_at,e.duration_minutes,
 (select count(*) from private.advanced_exam_questions q where q.exam_id=e.id),
 (select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),
 e.negative_marking,e.floor_at_zero
 from private.advanced_exams e where private.assessment_teacher(e.batch_id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
create or replace function public.advanced_question_catalog(p_after uuid default null,p_archived boolean default false)
returns table(id uuid,title text,revision integer,archived_at timestamptz,question_count bigint,total_marks numeric)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 return query select s.id,s.title,s.revision,s.archived_at,count(q.id),coalesce(sum(q.marks),0)
 from private.advanced_question_sets s left join private.advanced_questions q on q.set_id=s.id
 where s.educator_id=actor and (s.archived_at is not null)=p_archived and (p_after is null or s.id>p_after)
 group by s.id,s.title,s.revision,s.archived_at order by s.id limit 51;
end $$;
create or replace function public.read_advanced_question_set(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; s private.advanced_question_sets%rowtype; payload jsonb;
begin
 perform private.exam_auth_session();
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
create or replace function public.student_advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,title text,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,attempt_id uuid,deadline timestamptz,submitted_at timestamptz,server_now timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform private.exam_auth_session();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student' and p.status='active') then raise exception 'Not authorized' using errcode='42501';end if;
 return query select e.id,e.title,e.opens_at,e.closes_at,e.duration_minutes,t.id,t.deadline,t.submitted_at,statement_timestamp()
 from private.advanced_exams e left join private.advanced_exam_attempts t on t.exam_id=e.id and t.student_id=auth.uid()
 where private.can_access_advanced_free_exam(e.id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
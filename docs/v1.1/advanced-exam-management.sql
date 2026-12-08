-- Candidate only. Requires advanced-exam-foundation.sql.
begin;
create function public.advanced_exam_catalog(p_after uuid default null)
returns table(id uuid,batch_id uuid,series_id uuid,title text,lifecycle text,revision integer,opens_at timestamptz,closes_at timestamptz,duration_minutes integer,question_count bigint,total_marks numeric,negative_marking boolean,floor_at_zero boolean)
language plpgsql security definer set search_path='' as $$
begin
 perform private.require_academic_educator();
 return query select e.id,e.batch_id,e.series_id,e.title,e.lifecycle,e.revision,e.opens_at,e.closes_at,e.duration_minutes,
 (select count(*) from private.advanced_exam_questions q where q.exam_id=e.id),
 (select sum(q.marks) from private.advanced_exam_questions q where q.exam_id=e.id),
 e.negative_marking,e.floor_at_zero
 from private.advanced_exams e where private.assessment_teacher(e.batch_id) and (p_after is null or e.id>p_after)
 order by e.id limit 51;
end $$;
create function public.manage_advanced_exam_draft(p_id uuid,p_revision integer,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; e private.advanced_exams%rowtype; bid uuid; sid uuid; n bigint;
begin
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
-- Prevent archiving a series that has published advanced exams, even via legacy RPC.
create function private.guard_advanced_series_archive() returns trigger language plpgsql set search_path='' as $$
begin
 if new.lifecycle='archived' and old.lifecycle is distinct from new.lifecycle and exists(select 1 from private.advanced_exams e where e.series_id=old.id and e.lifecycle='published') then
 raise exception 'Series contains published advanced exams' using errcode='23514';
 end if;
 return new;
end $$;
create trigger guard_advanced_series_archive before update of lifecycle on public.test_series for each row execute function private.guard_advanced_series_archive();
revoke all on function public.advanced_exam_catalog(uuid),public.manage_advanced_exam_draft(uuid,integer,text),private.guard_advanced_series_archive() from public,anon,authenticated;
-- Activation must reconcile series publication criteria (currently legacy exams only).
-- No student APIs, premium publication, or live grants.
commit;

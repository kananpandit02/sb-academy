-- Scoped test-series activation candidate; device admission and educator MFA mandatory.
create or replace function public.create_test_series_draft(p_batch uuid,p_title text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; sid uuid;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(trim(p_description))>5000 then raise exception 'Invalid series' using errcode='22023';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor for update of b for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if exists(select 1 from public.test_series s where s.batch_id=p_batch and lower(trim(s.title))=lower(trim(p_title)) and s.lifecycle<>'archived') then raise exception 'Series title already exists' using errcode='23505';end if;
 insert into public.test_series(batch_id,title,description,lifecycle) values(p_batch,trim(p_title),trim(p_description),'draft') returning id into sid;
 insert into private.test_series_management_audit(series_id,actor_id,action) values(sid,actor,'create');
 return sid;
end $$;

create or replace function public.manage_test_series(p_id uuid,p_revision integer,p_action text,p_title text default null,p_description text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype; bid uuid;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 select batch_id into bid from public.test_series where id=p_id;
 if not found then return 'unavailable';end if;
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=bid and ce.educator_id=actor for update of b for share of ce;
 if not found then return 'unavailable';end if;
 select * into s from public.test_series where id=p_id and batch_id=bid for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.revision>=2147483647 then return 'unavailable';end if;
 case p_action
 when 'edit' then
 if s.lifecycle='archived' or p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(trim(p_description))>5000 then return 'invalid';end if;
 if exists(select 1 from public.test_series x where x.batch_id=bid and x.id<>s.id and x.lifecycle<>'archived' and lower(trim(x.title))=lower(trim(p_title))) then return 'duplicate';end if;
 update public.test_series set title=trim(p_title),description=trim(p_description),revision=revision+1 where id=s.id;
 when 'publish' then
 -- Free-only until the exam access boundary and commercial authorization are tested.
 if s.lifecycle<>'draft' or s.access_model<>'free' or not exists(select 1 from public.assessments a where a.series_id=s.id and a.batch_id=bid and a.published and a.access_model='free') then return 'invalid';end if;
 update public.test_series set lifecycle='published',revision=revision+1 where id=s.id;
 when 'archive' then
 -- Conservative compatibility: do not hide series containing published assessments or attempts.
 if s.lifecycle='archived' or exists(select 1 from public.assessments a where a.series_id=s.id and (a.published or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id))) then return 'invalid';end if;
 update public.test_series set lifecycle='archived',revision=revision+1 where id=s.id;
 else return 'invalid';
 end case;
 insert into private.test_series_management_audit(series_id,actor_id,action,previous_values)
 values(s.id,actor,p_action,to_jsonb(s));
 return 'updated';
end $$;

create or replace function public.reschedule_draft_test(p_id uuid,p_revision integer,p_open timestamptz,p_close timestamptz,p_duration integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assessments%rowtype;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if p_open is null or p_close is null or p_duration is null or p_duration not between 1 and 240 or p_open<=clock_timestamp() or p_close<p_open+make_interval(mins=>p_duration) then return 'invalid';end if;
 select * into a from public.assessments where id=p_id and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from a.scheduling_revision then return 'conflict';end if;
 if a.scheduling_revision>=2147483647 or a.published or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 if a.series_id is not null and not exists(select 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle<>'archived' and s.access_model='free') then return 'unavailable';end if;
 update public.assessments set opens_at=p_open,closes_at=p_close,duration_minutes=p_duration,scheduling_revision=scheduling_revision+1 where id=a.id;
 insert into private.test_schedule_audit(assessment_id,actor_id,action,previous_values)
 values(a.id,actor,'schedule',jsonb_build_object('opens_at',a.opens_at,'closes_at',a.closes_at,'duration_minutes',a.duration_minutes,'revision',a.scheduling_revision));
 return 'updated';
end $$;

create or replace function public.order_draft_series_tests(p_series uuid,p_revision integer,p_ids uuid[],p_revisions integer[])
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; s public.test_series%rowtype; a public.assessments%rowtype; n integer; i integer;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 n:=cardinality(p_ids);
 if n is null or n not between 1 and 100 or cardinality(p_revisions) is distinct from n or array_ndims(p_ids)<>1 or array_ndims(p_revisions)<>1 or array_lower(p_ids,1)<>1 or array_lower(p_revisions,1)<>1 or array_position(p_ids,null) is not null or array_position(p_revisions,null) is not null or (select count(distinct x) from unnest(p_ids) x)<>n then return 'invalid';end if;
 select * into s from public.test_series where id=p_series and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if p_revision is distinct from s.revision then return 'conflict';end if;
 if s.lifecycle<>'draft' or s.access_model<>'free' or s.revision>=2147483647 then return 'unavailable';end if;
 perform 1 from public.assessments where series_id=s.id order by id for update;
 if (select count(*) from public.assessments where series_id=s.id)<>n then return 'conflict';end if;
 for i in 1..n loop
 select * into a from public.assessments where id=p_ids[i] and series_id=s.id and batch_id=s.batch_id;
 if not found or a.scheduling_revision is distinct from p_revisions[i] then return 'conflict';end if;
 if a.published or a.scheduling_revision>=2147483647 or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 end loop;
 insert into private.test_schedule_audit(assessment_id,actor_id,action,previous_values)
 select a.id,actor,'order',jsonb_build_object('series_position',a.series_position,'revision',a.scheduling_revision) from public.assessments a where a.series_id=s.id;
 -- Clear positions before assigning new ones to avoid transient unique conflicts.
 update public.assessments set series_position=null where series_id=s.id;
 for i in 1..n loop
 update public.assessments set series_position=i,scheduling_revision=scheduling_revision+1 where id=p_ids[i];
 end loop;
 update public.test_series set revision=revision+1 where id=s.id;
 return 'updated';
end $$;

create or replace function public.classify_draft_test(p_id uuid,p_revision integer,p_model text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; a public.assessments%rowtype;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 if p_model is null or p_model not in ('free','premium') then return 'invalid';end if;
 select * into a from public.assessments where id=p_id and private.assessment_teacher(batch_id) for update;
 if not found then return 'unavailable';end if;
 if a.scheduling_revision is distinct from p_revision then return 'conflict';end if;
 if a.published or a.scheduling_revision>=2147483647 or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id) then return 'unavailable';end if;
 if a.series_id is not null and not exists(select 1 from public.test_series s where s.id=a.series_id and s.batch_id=a.batch_id and s.lifecycle<>'archived') then return 'unavailable';end if;
 if a.access_model=p_model then return 'updated';end if;
 if a.price_paise is not null then return 'unavailable';end if;
 insert into private.test_offer_audit(assessment_id,actor_id,previous_model,previous_price_paise,previous_revision)
 values(a.id,actor,a.access_model,a.price_paise,a.scheduling_revision);
 update public.assessments set access_model=p_model,scheduling_revision=scheduling_revision+1 where id=a.id;
 return 'updated';
end $$;
revoke all on function public.create_test_series_draft(uuid,text,text),
 public.manage_test_series(uuid,integer,text,text,text),
 public.reschedule_draft_test(uuid,integer,timestamptz,timestamptz,integer),
 public.order_draft_series_tests(uuid,integer,uuid[],integer[]),
 public.classify_draft_test(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.create_test_series_draft(uuid,text,text),
 public.manage_test_series(uuid,integer,text,text,text),
 public.reschedule_draft_test(uuid,integer,timestamptz,timestamptz,integer),
 public.order_draft_series_tests(uuid,integer,uuid[],integer[]),
 public.classify_draft_test(uuid,integer,text) to authenticated;

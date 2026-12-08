-- Candidate only; test on isolated database before enabling.

create table private.batch_change_events(
 id bigint generated always as identity primary key,
 batch_id uuid not null references public.batches(id),
 actor_id uuid not null references public.profiles(id),
 previous_values jsonb not null,
 new_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.batch_change_events enable row level security;
revoke all on private.batch_change_events from public,anon,authenticated;
create function public.educator_batch_summary(p_batch uuid)
returns table(occupied bigint,capacity integer,remaining bigint)
language plpgsql security definer set search_path='' as $$
declare actor uuid; cap integer; used bigint;
begin
 actor:=private.require_academic_educator();
 select b.capacity into cap from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=p_batch and ce.educator_id=actor;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select count(*) into used from public.enrollments e where e.batch_id=p_batch and e.status='approved';
 return query select used,cap,case when cap is null then null else greatest(0::bigint,cap-used) end;
end $$;
create function public.update_educator_batch(p_batch uuid,p_title text,p_capacity integer,p_expected_title text,p_expected_capacity integer)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; b public.batches%rowtype; cid uuid; used bigint;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or (p_capacity is not null and p_capacity not between 1 and 500) then return 'invalid';end if;
 select x.course_id into cid from public.batches x join public.course_educators ce on ce.course_id=x.course_id where x.id=p_batch and ce.educator_id=actor;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 -- Same course-first lock order as existing free enrollment.
 perform 1 from public.courses c join public.course_educators ce on ce.course_id=c.id where c.id=cid and ce.educator_id=actor and c.status in ('draft','published') for update of c for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 select * into b from public.batches where id=p_batch and course_id=cid for update;
 if not found then return 'unavailable';end if;
 if b.title is distinct from p_expected_title or b.capacity is distinct from p_expected_capacity then return 'conflict';end if;
 select count(*) into used from public.enrollments where batch_id=p_batch and status='approved';
 if p_capacity is not null and p_capacity<used then return 'capacity_below_enrollment';end if;
 update public.batches set title=trim(p_title),capacity=p_capacity where id=p_batch;
 insert into private.batch_change_events(batch_id,actor_id,previous_values,new_values) values(p_batch,actor,jsonb_build_object('title',b.title,'capacity',b.capacity),jsonb_build_object('title',trim(p_title),'capacity',p_capacity));
 return 'updated';
end $$;
revoke all on function public.educator_batch_summary(uuid),public.update_educator_batch(uuid,text,integer,text,integer) from public,anon,authenticated;
-- Enable authenticated execute only after authorization and concurrency tests.

-- Candidate only; no execute grant until isolated authorization tests pass.

create function public.educator_batch_students(p_batch uuid,p_after uuid default null)
returns table(student_id uuid,display_name text,enrolled_at timestamptz,released_results bigint,earned_marks bigint,possible_marks numeric)
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.require_academic_educator();
 perform 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id
 where b.id=p_batch and ce.educator_id=actor for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 return query
 with roster as (
 select e.student_id,p.display_name::text as name,e.created_at
 from public.enrollments e join public.profiles p on p.id=e.student_id
 where e.batch_id=p_batch and e.status='approved' and p.role='student' and p.status='active'
 and (p_after is null or e.student_id>p_after)
 order by e.student_id limit 51
 ), totals as (
 select a.id,sum(q.marks)::bigint as maximum
 from public.assessments a join public.assessment_questions q on q.assessment_id=a.id
 where a.batch_id=p_batch and a.published and a.results_released_at is not null group by a.id
 ), stats as (
 select t.student_id,count(*) as completed,sum(t.score)::bigint as earned,sum(x.maximum) as possible
 from public.assessment_attempts t join totals x on x.id=t.assessment_id join roster r on r.student_id=t.student_id
 where t.submitted_at is not null and t.score is not null and x.maximum>0
 group by t.student_id
 )
 select r.student_id,r.name,r.created_at,coalesce(s.completed,0::bigint),s.earned,s.possible
 from roster r left join stats s on s.student_id=r.student_id order by r.student_id;
end $$;
revoke all on function public.educator_batch_students(uuid,uuid) from public,anon,authenticated;
-- Only names, enrollment dates and released marks; no email, phone, or private identity fields.
-- Do not enable before testing role, MFA, cross-batch isolation and device policy integration.

-- Candidate: collection management, backward compatible with migration 016.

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

-- Candidate only. Preserve existing PDF upload compatibility.

alter table public.study_materials add column description text not null default '' check(char_length(description)<=2000);
alter table public.study_materials add column category text not null default 'notes' check(category in ('notes','worksheet','reference','solution','other'));
alter table public.study_materials add column archived_at timestamptz;
alter table public.study_materials add column revision integer not null default 0;
create table private.study_material_events(
 id bigint generated always as identity primary key,
 material_id uuid not null references public.study_materials(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('edit','archive','restore')),
 previous_values jsonb not null,
 created_at timestamptz not null default now()
);
alter table private.study_material_events enable row level security;
revoke all on private.study_material_events from public,anon,authenticated;
-- Restrictive policy preserves existing educator access but excludes archived
-- materials for students. Existing storage reads inherit metadata visibility.
create policy active_material_visibility on public.study_materials as restrictive for select to authenticated using(
 archived_at is null or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.role='educator' and (select auth.jwt()->>'aal')='aal2')
);
-- Independently deny archived downloads and uploads, including educator access.
create policy active_material_storage_read on storage.objects as restrictive for select to authenticated using(
 bucket_id<>'study-materials' or exists(select 1 from public.study_materials m where m.object_path=name and m.ready and m.archived_at is null)
);
create policy active_material_storage_insert on storage.objects as restrictive for insert to authenticated with check(
 bucket_id<>'study-materials' or exists(select 1 from public.study_materials m where m.object_path=name and not m.ready and m.archived_at is null and m.created_by=(select auth.uid()))
);
create function public.manage_study_material(p_id uuid,p_revision integer,p_action text,p_title text default null,p_description text default null,p_category text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.study_materials%rowtype;
begin
 actor:=private.require_academic_educator();
 select m.* into v from public.study_materials m join public.batches b on b.id=m.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where m.id=p_id and ce.educator_id=actor for update of m for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 if p_action='edit' then
 if v.archived_at is not null or p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(p_description)>2000 or p_category is null or p_category not in ('notes','worksheet','reference','solution','other') then return 'invalid';end if;
 update public.study_materials set title=trim(p_title),description=trim(p_description),category=p_category,revision=revision+1 where id=p_id;
 elsif p_action='archive' then
 if v.archived_at is not null then return 'unavailable';end if;
 update public.study_materials set archived_at=clock_timestamp(),revision=revision+1 where id=p_id;
 elsif p_action='restore' then
 if v.archived_at is null or not v.ready then return 'unavailable';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='study-materials' and o.name=v.object_path) then return 'unavailable';end if;
 update public.study_materials set archived_at=null,revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.study_material_events(material_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
revoke all on function public.manage_study_material(uuid,integer,text,text,text,text) from public,anon,authenticated;
-- No new execution grants. Existing signed URLs survive until expiration.
-- Test existing upload/complete/download paths, archive races and cross-batch access.

-- Unapplied candidate; depends on study-material-management.sql.
-- Separate private bucket for new formats; legacy PDF bucket stays unchanged.

alter table public.study_materials add column file_format text not null default 'pdf' check(file_format in ('pdf','docx','pptx','jpg','png','webp'));
alter table public.study_materials add column storage_bucket text not null default 'study-materials' check(storage_bucket in ('study-materials','study-materials-v2'));
-- Replace the original unnamed path constraint by identifying its expression.
do $$
declare n text;
begin
 select conname into strict n from pg_catalog.pg_constraint where conrelid='public.study_materials'::regclass and contype='c' and pg_get_constraintdef(oid) like '%object_path%';
 execute format('alter table public.study_materials drop constraint %I',n);
end $$;
alter table public.study_materials add constraint study_material_format_path check(object_path=batch_id::text||'/'||id::text||'.'||file_format and (storage_bucket='study-materials-v2' or file_format='pdf'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('study-materials-v2','study-materials-v2',false,26214400,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png','image/webp']);
create function public.reserve_material_v2(p_batch uuid,p_title text,p_format text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid:=gen_random_uuid(); path text;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_format is null or p_format not in ('pdf','docx','pptx','jpg','png','webp') then return null;end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if (select count(*) from public.study_materials where batch_id=p_batch)>=100 then return null;end if;
 path:=p_batch::text||'/'||resource::text||'.'||p_format;
 insert into public.study_materials(id,batch_id,title,object_path,created_by,file_format,storage_bucket) values(resource,p_batch,trim(p_title),path,actor,p_format,'study-materials-v2');
 return path;
end $$;
create policy material_v2_upload on storage.objects for insert to authenticated with check(
 bucket_id='study-materials-v2' and exists(select 1 from public.study_materials m where m.storage_bucket='study-materials-v2' and m.object_path=name and m.created_by=(select auth.uid()) and not m.ready and m.archived_at is null)
);
create policy material_v2_download on storage.objects for select to authenticated using(
 bucket_id='study-materials-v2' and exists(select 1 from public.study_materials m where m.storage_bucket='study-materials-v2' and m.object_path=name and m.ready and m.archived_at is null)
);
create function public.complete_material_v2(p_path text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.study_materials%rowtype; expected_mime text; max_bytes bigint;
begin
 actor:=private.require_academic_educator();
 select m.* into v from public.study_materials m join public.batches b on b.id=m.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where m.object_path=p_path and m.storage_bucket='study-materials-v2' and m.created_by=actor and ce.educator_id=actor and m.archived_at is null for update of m for share of ce;
 if not found then return null;end if;
 if v.ready then return v.id;end if;
 expected_mime:=case v.file_format when 'pdf' then 'application/pdf' when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation' when 'jpg' then 'image/jpeg' when 'png' then 'image/png' when 'webp' then 'image/webp' end;
 max_bytes:=case v.file_format when 'pdf' then 26214400 when 'pptx' then 26214400 when 'docx' then 10485760 else 5242880 end;
 if not exists(select 1 from storage.objects o where o.bucket_id=v.storage_bucket and o.name=v.object_path and o.metadata->>'mimetype'=expected_mime and case when o.metadata->>'size' ~ '^[0-9]{1,10}$' then (o.metadata->>'size')::bigint between 12 and max_bytes else false end) then return null;end if;
 update public.study_materials set ready=true,revision=revision+1 where id=v.id;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'material_upload',v.id);
 return v.id;
end $$;
revoke all on function public.reserve_material_v2(uuid,text,text),public.complete_material_v2(text) from public,anon,authenticated;
-- Before grants: restrict legacy completion and restore RPCs to correct bucket;
-- add trusted content scanning, abandoned reservation cleanup, and quota tests.

-- Candidate only. Apply after study-material-formats.sql.

create or replace function public.complete_study_material(p_path text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 select m.id into resource from public.study_materials m join public.batches b on b.id=m.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where m.object_path=p_path and m.created_by=actor and ce.educator_id=actor and m.storage_bucket='study-materials' and m.archived_at is null and not m.ready for update of m for share of ce;
 if resource is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if not exists(select 1 from storage.objects where bucket_id='study-materials' and name=p_path) then raise exception 'File missing' using errcode='22023'; end if;
 update public.study_materials set ready=true,revision=revision+1 where id=resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'material_upload',resource);
 return resource;
end; $$;
create or replace function public.manage_study_material(p_id uuid,p_revision integer,p_action text,p_title text default null,p_description text default null,p_category text default null)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid; v public.study_materials%rowtype;
begin
 actor:=private.require_academic_educator();
 select m.* into v from public.study_materials m join public.batches b on b.id=m.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where m.id=p_id and ce.educator_id=actor for update of m for share of ce;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if v.revision is distinct from p_revision then return 'conflict';end if;
 if p_action='edit' then
 if v.archived_at is not null or p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_description is null or char_length(p_description)>2000 or p_category is null or p_category not in ('notes','worksheet','reference','solution','other') then return 'invalid';end if;
 update public.study_materials set title=trim(p_title),description=trim(p_description),category=p_category,revision=revision+1 where id=p_id;
 elsif p_action='archive' then
 if v.archived_at is not null then return 'unavailable';end if;
 update public.study_materials set archived_at=clock_timestamp(),revision=revision+1 where id=p_id;
 elsif p_action='restore' then
 if v.archived_at is null or not v.ready then return 'unavailable';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id=v.storage_bucket and o.name=v.object_path) then return 'unavailable';end if;
 update public.study_materials set archived_at=null,revision=revision+1 where id=p_id;
 else return 'invalid';end if;
 insert into private.study_material_events(material_id,actor_id,action,previous_values) values(p_id,actor,p_action,to_jsonb(v));
 return 'updated';
end $$;
-- Enforce bucket identity even if another permissive policy is added.
create policy material_bucket_identity_read on storage.objects as restrictive for select to authenticated using (
 bucket_id not in ('study-materials','study-materials-v2') or exists (
 select 1 from public.study_materials m where m.storage_bucket=bucket_id and m.object_path=name and m.ready and m.archived_at is null)
);
create policy material_bucket_identity_insert on storage.objects as restrictive for insert to authenticated with check (
 bucket_id not in ('study-materials','study-materials-v2') or exists (
 select 1 from public.study_materials m where m.storage_bucket=bucket_id and m.object_path=name and not m.ready and m.archived_at is null and m.created_by=(select auth.uid()))
);
-- Browser uploads remain immutable; prevent other policies from enabling replacement.
create policy material_immutable_update on storage.objects as restrictive for update to authenticated using (
 bucket_id not in ('study-materials','study-materials-v2')
) with check (bucket_id not in ('study-materials','study-materials-v2'));
create policy material_immutable_delete on storage.objects as restrictive for delete to authenticated using (
 bucket_id not in ('study-materials','study-materials-v2')
);
revoke all on function public.manage_study_material(uuid,integer,text,text,text,text) from public,anon,authenticated;
-- Legacy completion retains its existing authenticated grant and authorization.
-- No new execution grants. Trusted scanning and cleanup worker still required.

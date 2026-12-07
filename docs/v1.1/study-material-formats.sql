-- Unapplied candidate; depends on study-material-management.sql.
-- Separate private bucket for new formats; legacy PDF bucket stays unchanged.
begin;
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
commit;

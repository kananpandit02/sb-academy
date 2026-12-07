-- Candidate only. Apply after study-material-formats.sql.
begin;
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
commit;

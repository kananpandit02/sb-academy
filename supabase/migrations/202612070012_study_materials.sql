begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('study-materials','study-materials',false,5242880,array['application/pdf']);
create table public.study_materials(
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.batches(id) on delete restrict,
 title text not null check(char_length(title) between 1 and 200),
 object_path text not null unique,
 created_by uuid not null references public.profiles(id),
 ready boolean not null default false,
 created_at timestamptz not null default now(),
 check(object_path=batch_id::text||'/'||id::text||'.pdf')
);
create index study_materials_batch_idx on public.study_materials(batch_id,created_at);
alter table public.study_materials enable row level security;
revoke all on public.study_materials from public,anon,authenticated;
grant select on public.study_materials to authenticated;
create policy material_read on public.study_materials for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
 (p.role='educator' and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.batches b join public.course_educators ce on ce.course_id=b.course_id where b.id=study_materials.batch_id and ce.educator_id=p.id))
 or (ready and p.role='student' and exists(select 1 from public.enrollments e where e.batch_id=study_materials.batch_id and e.student_id=p.id and e.status='approved'))
 ))
);
-- Storage access follows the same metadata RLS; no public URLs or client overwrite.
create policy academy_material_download on storage.objects for select to authenticated using(
 bucket_id='study-materials' and exists(select 1 from public.study_materials m where m.object_path=name and m.ready)
);
create policy academy_material_upload on storage.objects for insert to authenticated with check(
 bucket_id='study-materials' and exists(select 1 from public.study_materials m where m.object_path=name and not m.ready and m.created_by=(select auth.uid()))
);
alter table private.academic_audit drop constraint academic_audit_action_check;
alter table private.academic_audit add constraint academic_audit_action_check check(action in ('course_create','batch_create','course_update','course_publish','student_enroll','live_class_create','material_upload'));
create function public.reserve_study_material(p_batch uuid,p_title text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid:=gen_random_uuid(); path text;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 then raise exception 'Invalid title' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if (select count(*) from public.study_materials where batch_id=p_batch)>=100 then raise exception 'Material limit reached' using errcode='22023'; end if;
 path:=p_batch::text||'/'||resource::text||'.pdf';
 insert into public.study_materials(id,batch_id,title,object_path,created_by) values(resource,p_batch,trim(p_title),path,actor);
 return path;
end; $$;
create function public.complete_study_material(p_path text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 select m.id into resource from public.study_materials m join public.batches b on b.id=m.batch_id join public.course_educators ce on ce.course_id=b.course_id
 where m.object_path=p_path and m.created_by=actor and ce.educator_id=actor and not m.ready for update of m for share of ce;
 if resource is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if not exists(select 1 from storage.objects where bucket_id='study-materials' and name=p_path) then raise exception 'File missing' using errcode='22023'; end if;
 update public.study_materials set ready=true where id=resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'material_upload',resource);
 return resource;
end; $$;
revoke all on function public.reserve_study_material(uuid,text),public.complete_study_material(text) from public,anon,authenticated;
grant execute on function public.reserve_study_material(uuid,text),public.complete_study_material(text) to authenticated;
commit;

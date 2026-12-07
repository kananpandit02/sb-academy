-- Candidate only. Preserve existing PDF upload compatibility.
begin;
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
commit;

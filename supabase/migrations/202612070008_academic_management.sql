begin;
create table private.academic_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 action text not null check(action in ('course_create','batch_create')),
 resource_id uuid not null,
 created_at timestamptz not null default now()
);
alter table private.academic_audit enable row level security;
revoke all on private.academic_audit from public,anon,authenticated;

create function private.require_academic_educator() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 if coalesce(auth.jwt()->>'aal','') <> 'aal2' then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 select id into actor from public.profiles where id=auth.uid() and role='educator' and status='active' for share;
 if actor is null then raise exception 'Not authorized' using errcode='42501'; end if;
 return actor;
end; $$;
revoke all on function private.require_academic_educator() from public,anon,authenticated;

create function public.create_educator_course(p_title text,p_description text,p_level text,p_locale text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200
 or p_description is null or char_length(p_description)>10000
 or p_level is null or char_length(trim(p_level)) not between 1 and 100
 or p_locale is null or p_locale not in ('en','bn','hi') then
  raise exception 'Invalid course' using errcode='22023';
 end if;
 insert into public.courses(title,description,academic_level,teaching_locale,status)
 values(trim(p_title),p_description,trim(p_level),p_locale,'draft') returning id into resource;
 insert into public.course_educators(course_id,educator_id) values(resource,actor);
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'course_create',resource);
 return resource;
end; $$;
revoke all on function public.create_educator_course(text,text,text,text) from public,anon,authenticated;
grant execute on function public.create_educator_course(text,text,text,text) to authenticated;

create function public.create_educator_batch(p_course uuid,p_title text,p_capacity integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200
 or (p_capacity is not null and p_capacity not between 1 and 500) then
  raise exception 'Invalid batch' using errcode='22023';
 end if;
 perform 1 from public.courses c join public.course_educators ce on ce.course_id=c.id
 where c.id=p_course and ce.educator_id=actor and c.status='draft' for share of c,ce;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 insert into public.batches(course_id,title,capacity) values(p_course,trim(p_title),p_capacity) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'batch_create',resource);
 return resource;
end; $$;
revoke all on function public.create_educator_batch(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.create_educator_batch(uuid,text,integer) to authenticated;
commit;

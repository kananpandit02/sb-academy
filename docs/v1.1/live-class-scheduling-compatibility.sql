-- Candidate; depends on live-class-lifecycle.sql.
begin;
create or replace function public.schedule_live_class(p_batch uuid,p_title text,p_start timestamptz,p_end timestamptz,p_meet text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; resource uuid;
begin
 actor:=private.require_academic_educator();
 if p_title is null or char_length(trim(p_title)) not between 1 and 200 or p_start is null or p_end is null
 or not isfinite(p_start) or not isfinite(p_end) or p_start<=now() or p_end<=p_start or p_end>p_start+interval '8 hours'
 or p_meet is null or p_meet !~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 then raise exception 'Invalid class' using errcode='22023'; end if;
 perform 1 from public.batches b join public.courses c on c.id=b.course_id join public.course_educators ce on ce.course_id=c.id
 where b.id=p_batch and ce.educator_id=actor and c.status='published' for share of c,ce for update of b;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if exists(select 1 from public.live_classes where batch_id=p_batch and cancelled_at is null and starts_at<p_end and ends_at>p_start) then raise exception 'Class overlaps' using errcode='22023'; end if;
 insert into public.live_classes(batch_id,title,starts_at,ends_at,meet_url) values(p_batch,trim(p_title),p_start,p_end,p_meet) returning id into resource;
 insert into private.academic_audit(actor_id,action,resource_id) values(actor,'live_class_create',resource);
 return resource;
end; $$;
commit;

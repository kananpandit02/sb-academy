-- Unapplied candidate; after advanced-exam-attachment-management.
begin;
create function public.sb_list_exam_attachments(p_user uuid,p_session uuid,p_digest text,p_attempt uuid)
returns table(id uuid,question_id uuid,format text,byte_size integer,ready boolean)
language plpgsql security definer set search_path='' as $$
declare t private.advanced_exam_attempts%rowtype;
begin
 t:=private.lock_exam_attachment_attempt(p_user,p_session,p_digest,p_attempt);
 return query select a.id,a.question_id,a.format,a.byte_size,a.ready_at is not null from private.advanced_exam_attachments a where a.attempt_id=t.id and a.discarded_at is null;
end $$;
create function public.educator_exam_attachment_catalog(p_exam uuid,p_after uuid default null)
returns table(id uuid,attempt_id uuid,question_id uuid,student_id uuid,format text,byte_size integer)
language plpgsql security definer set search_path='' as $$
begin
 if private.has_admitted_session() is distinct from true then raise exception 'Session unavailable' using errcode='42501';end if;
 if not exists(select 1 from private.advanced_exams e where e.id=p_exam and private.assessment_teacher(e.batch_id)) then raise exception 'Not authorized' using errcode='42501';end if;
 return query select a.id,a.attempt_id,a.question_id,a.student_id,a.format,a.byte_size from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id where a.exam_id=p_exam and t.submitted_at is not null and a.ready_at is not null and a.discarded_at is null and (p_after is null or a.id>p_after) order by a.id limit 51;
end $$;
create function public.educator_exam_attachment_path(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select a.object_path from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id join private.advanced_exams e on e.id=a.exam_id where private.has_admitted_session() and a.id=p_id and t.submitted_at is not null and a.ready_at is not null and a.discarded_at is null and private.assessment_teacher(e.batch_id)
$$;
alter table private.advanced_exam_attachments add column purged_at timestamptz;
-- Cleanup candidates: discarded files or abandoned pending reservations of closed attempts.
-- Never delete ready submitted answers. Worker must use Storage API and verify absence.
create function public.sb_exam_attachment_cleanup_candidates() returns table(id uuid,object_path text)
language sql security definer set search_path='' as $$
 select a.id,a.object_path from private.advanced_exam_attachments a join private.advanced_exam_attempts t on t.id=a.attempt_id where a.purged_at is null and a.reserved_at<clock_timestamp()-interval '24 hours' and (a.discarded_at is not null or (a.ready_at is null and (t.submitted_at is not null or t.deadline<=clock_timestamp()))) order by a.reserved_at limit 50
$$;
create function public.sb_exam_attachment_confirm_purge(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update private.advanced_exam_attachments a set purged_at=clock_timestamp(),discarded_at=coalesce(a.discarded_at,clock_timestamp()) from private.advanced_exam_attempts t where a.id=p_id and a.attempt_id=t.id and a.purged_at is null and a.reserved_at<clock_timestamp()-interval '24 hours' and (a.discarded_at is not null or (a.ready_at is null and (t.submitted_at is not null or t.deadline<=clock_timestamp()))) and not exists(select 1 from storage.objects o where o.bucket_id='advanced-exam-answers' and o.name=a.object_path);
 return found;
end $$;
create function public.sb_exam_attachment_usage() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('reserved_bytes',coalesce(sum(byte_size) filter(where purged_at is null),0),'ready_files',count(*) filter(where ready_at is not null and discarded_at is null),'discarded_files',count(*) filter(where discarded_at is not null and purged_at is null)) from private.advanced_exam_attachments
$$;
revoke all on function public.sb_list_exam_attachments(uuid,uuid,text,uuid),public.educator_exam_attachment_catalog(uuid,uuid),public.educator_exam_attachment_path(uuid),public.sb_exam_attachment_cleanup_candidates(),public.sb_exam_attachment_confirm_purge(uuid),public.sb_exam_attachment_usage() from public,anon,authenticated,service_role;
-- No grants until integration tests; cleanup must be isolated from late in-flight uploads.
-- Existing cumulative reservation cap deliberately unchanged until verified retention policy.
commit;

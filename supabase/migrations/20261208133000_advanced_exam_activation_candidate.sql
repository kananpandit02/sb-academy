-- Only the existing session-guarded, free examination APIs. No attachment, recovery or payment grants.
revoke all on function public.create_advanced_exam_draft(uuid,uuid,uuid,integer,text,timestamptz,timestamptz,integer,boolean,boolean),
 public.advanced_exam_catalog(uuid),
 public.manage_advanced_exam_draft(uuid,integer,text),
 public.student_advanced_exam_catalog(uuid),
 public.start_advanced_exam(uuid),
 public.read_advanced_attempt(uuid),
 public.save_advanced_exam_answers(uuid,integer,jsonb),
 public.submit_advanced_exam(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.create_advanced_exam_draft(uuid,uuid,uuid,integer,text,timestamptz,timestamptz,integer,boolean,boolean),
 public.advanced_exam_catalog(uuid),
 public.manage_advanced_exam_draft(uuid,integer,text),
 public.student_advanced_exam_catalog(uuid),
 public.start_advanced_exam(uuid),
 public.read_advanced_attempt(uuid),
 public.save_advanced_exam_answers(uuid,integer,jsonb),
 public.submit_advanced_exam(uuid,integer,jsonb) to authenticated;

-- Disposable CI only: exercise actual candidate functions as authenticated.
begin;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table private.fixture_membership(actor uuid,batch uuid,kind text,primary key(actor,batch));
create or replace function private.assessment_teacher(b uuid) returns boolean language sql stable as $$ select exists(select 1 from private.fixture_membership where actor=auth.uid() and batch=b and kind='educator') $$;
create or replace function private.can_access_advanced_free_exam(e uuid) returns boolean language sql stable as $$ select exists(select 1 from private.advanced_exams x join private.fixture_membership m on m.batch=x.batch_id where x.id=e and m.actor=auth.uid() and m.kind='student') $$;
-- Temporary grants are scoped to this transaction; rollback restores the pre-activation gate.
grant execute on function public.correct_advanced_grade(uuid,uuid,integer,numeric,text,text,boolean),public.release_advanced_exam_results(uuid,boolean),public.my_advanced_results(uuid),public.my_advanced_scorecard(uuid),public.advanced_exam_statistics(uuid),public.my_advanced_scope_rank(uuid,text),public.my_advanced_subject_rank(uuid),public.my_advanced_series_performance(uuid) to authenticated;
insert into public.profiles values
 ('00000000-0000-0000-0000-000000000001','educator','active'),
 ('00000000-0000-0000-0000-000000000002','student','active'),
 ('00000000-0000-0000-0000-000000000003','student','active'),
 ('00000000-0000-0000-0000-000000000004','educator','active'),
 ('00000000-0000-0000-0000-000000000005','student','active');
-- Synthetic admitted sessions; no real credentials.
insert into auth.sessions(id,user_id,not_after)
select ('90000000-0000-0000-0000-'||right(id::text,12))::uuid,id,null from public.profiles;
insert into private.registered_devices(id,user_id,credential_digest,display_label)
select ('91000000-0000-0000-0000-'||right(id::text,12))::uuid,id,repeat('a',64),'CI fixture' from public.profiles;
insert into private.device_sessions(session_id,user_id,device_id)
select ('90000000-0000-0000-0000-'||right(id::text,12))::uuid,id,('91000000-0000-0000-0000-'||right(id::text,12))::uuid from public.profiles;
insert into private.fixture_membership values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','educator'),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','student'),
 ('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','student'),
 ('00000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002','educator'),
 ('00000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','student');
insert into private.advanced_exams(id,batch_id,series_id,title,lifecycle,closes_at,floor_at_zero) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Exam','published',now()-interval '1 day',true);
insert into private.advanced_exam_questions values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',10,1,'written');
insert into private.advanced_exam_attempts values
 ('50000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',now(),now(),5,1,now()),
 ('50000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',now(),now(),8,1,now()),
 ('50000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005',now(),now(),10,1,now());
insert into private.advanced_exam_answers(attempt_id,question_id,marks,grading_feedback) values
 ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',5,'draft'),
 ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001',8,'draft'),
 ('50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001',10,'draft');
insert into private.advanced_rank_eligibility(student_id,approved,reviewed_by) values
 ('00000000-0000-0000-0000-000000000002',true,'00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000003',true,'00000000-0000-0000-0000-000000000001');
insert into private.advanced_exam_subjects values ('20000000-0000-0000-0000-000000000001','mathematics');
insert into private.advanced_exam_attachments(id,attempt_id,question_id,student_id,exam_id,format,byte_size,ready_at,reserved_at,object_path) values
 ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','pdf',100,now(),now(),'fixture/answer.pdf');
grant execute on function public.advanced_grading_queue(uuid,uuid),public.advanced_grading_detail(uuid),public.save_advanced_grade_draft(uuid,integer,uuid,numeric,text),public.commit_advanced_grades(uuid,integer,boolean),public.educator_exam_attachment_catalog(uuid,uuid),public.educator_exam_attachment_path(uuid) to authenticated;
set local role authenticated;
do $$
declare e uuid:='20000000-0000-0000-0000-000000000001'; a uuid:='50000000-0000-0000-0000-000000000001'; b uuid:='50000000-0000-0000-0000-000000000002'; q uuid:='40000000-0000-0000-0000-000000000001'; s uuid:='30000000-0000-0000-0000-000000000001'; scope text; r jsonb;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000002","aal":"aal2"}',true);
 if public.my_advanced_scorecard(a) is not null or exists(select 1 from public.my_advanced_results(null)) then raise exception 'Premature disclosure'; end if;
 begin perform public.release_advanced_exam_results(e,true); raise exception 'Student release allowed'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000004","aal":"aal2"}',true);
 begin perform public.advanced_exam_statistics(e); raise exception 'Cross-batch statistics allowed'; exception when insufficient_privilege then null; end;
 begin perform public.correct_advanced_grade(a,q,1,8,'ok','Reviewed answer',true); raise exception 'Cross-batch correction allowed'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
 if (select count(*) from public.advanced_grading_queue(e,null))<>3 then raise exception 'Grading queue failed';end if;
 if public.advanced_grading_detail(a)->>'id' is distinct from a::text then raise exception 'Grading detail failed';end if;
 if public.educator_exam_attachment_path('60000000-0000-0000-0000-000000000001') is distinct from 'fixture/answer.pdf' then raise exception 'Attachment path failed';end if;
 if (select count(*) from public.educator_exam_attachment_catalog(e,null))<>1 then raise exception 'Attachment catalog failed';end if;
 if public.correct_advanced_grade(a,q,1,8,'corrected','Reviewed answer',true) is distinct from 'corrected' then raise exception 'Correction failed';end if;
 if public.correct_advanced_grade(a,q,1,9,'ok','Reviewed answer',true) is distinct from 'conflict' then raise exception 'Stale revision accepted';end if;
 if public.release_advanced_exam_results(e,true) is distinct from 'released' then raise exception 'Release failed';end if;
 if public.release_advanced_exam_results(e,true) is distinct from 'released' then raise exception 'Repeat release failed';end if;
 if public.correct_advanced_grade(a,q,2,9,'ok','Reviewed answer',true) is distinct from 'locked' then raise exception 'Post-release correction accepted';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000002","aal":"aal2"}',true);
 if (public.my_advanced_scorecard(a)->>'score')::numeric is distinct from 8::numeric or public.my_advanced_scorecard(b) is not null then raise exception 'Scorecard isolation or correction failed';end if;
 if (select count(*) from public.my_advanced_results(null))<>1 then raise exception 'Result ownership failed';end if;
 foreach scope in array array['exam','series','batch','academy','week','month'] loop
 r:=public.my_advanced_scope_rank(e,scope);
 if r is distinct from '{"rank":1,"participants":2,"exams":1}'::jsonb then raise exception 'Rank tie or exclusion failed: % %',scope,r;end if;
 end loop;
 if public.my_advanced_scope_rank(e,'improvement') is not null then raise exception 'Single exam improvement accepted';end if;
 if public.my_advanced_subject_rank(e) is distinct from '{"rank":1,"participants":2,"exams":1}'::jsonb then raise exception 'Subject rank failed';end if;
 r:=public.my_advanced_series_performance(s);
 if (r->>'earned')::numeric is distinct from 8::numeric then raise exception 'Series ownership failed';end if;
 -- Valid actor but missing session must not expose any data.
 perform set_config('request.jwt.claims','{}',true);
 if public.my_advanced_scorecard(a) is not null or exists(select 1 from public.my_advanced_results(null)) or public.my_advanced_scope_rank(e,'exam') is not null or public.my_advanced_subject_rank(e) is not null or public.my_advanced_series_performance(s) is not null then raise exception 'Unadmitted session accessed results';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal1"}',true);
 begin perform public.advanced_grading_queue(e,null); raise exception 'Queue MFA bypass'; exception when insufficient_privilege then null; end;
 begin perform public.advanced_grading_detail(a); raise exception 'Detail MFA bypass'; exception when insufficient_privilege then null; end;
 begin perform public.save_advanced_grade_draft(a,2,q,9,'ok'); raise exception 'Draft MFA bypass'; exception when insufficient_privilege then null; end;
 begin perform public.commit_advanced_grades(a,2,true); raise exception 'Commit MFA bypass'; exception when insufficient_privilege then null; end;
 begin perform public.educator_exam_attachment_catalog(e,null); raise exception 'Catalog MFA bypass'; exception when insufficient_privilege then null; end;
 if public.educator_exam_attachment_path('60000000-0000-0000-0000-000000000001') is not null then raise exception 'Attachment MFA bypass';end if;
 begin perform public.advanced_exam_statistics(e); raise exception 'MFA bypass'; exception when insufficient_privilege then null; end;
 begin perform public.release_advanced_exam_results(e,true); raise exception 'MFA release bypass'; exception when insufficient_privilege then null; end;
 begin perform public.correct_advanced_grade(a,q,2,9,'ok','Reviewed answer',true); raise exception 'MFA correction bypass'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- A second examination begins with an ungraded written answer and a negative objective mark.
insert into private.advanced_exams(id,batch_id,series_id,title,lifecycle,closes_at,floor_at_zero) values
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Second exam','published',now()-interval '1 hour',false);
insert into private.advanced_exam_questions(id,exam_id,marks,position,kind) values
 ('40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002',10,1,'written'),
 ('40000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002',5,2,'single');
insert into private.advanced_exam_attempts(id,exam_id,student_id,submitted_at,deadline,score) values
 ('50000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',now(),now(),null),
 ('50000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',now(),now(),-2);
insert into private.advanced_exam_answers(attempt_id,question_id,marks) values
 ('50000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000002',null),
 ('50000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000003',-5),
 ('50000000-0000-0000-0000-000000000005','40000000-0000-0000-0000-000000000002',0),
 ('50000000-0000-0000-0000-000000000005','40000000-0000-0000-0000-000000000003',-2);
set local role authenticated;
do $lifecycle$
declare e uuid:='20000000-0000-0000-0000-000000000002'; a uuid:='50000000-0000-0000-0000-000000000004'; q uuid:='40000000-0000-0000-0000-000000000002'; r jsonb;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
 if public.release_advanced_exam_results(e,true) is distinct from 'incomplete' then raise exception 'Ungraded exam published';end if;
 if public.commit_advanced_grades(a,1,true)->>'status' is distinct from 'incomplete' then raise exception 'Missing draft accepted';end if;
 if public.save_advanced_grade_draft(a,1,q,11,'invalid')->>'status' is distinct from 'invalid' then raise exception 'Overmaximum draft accepted';end if;
 r:=public.save_advanced_grade_draft(a,1,q,1,'Reviewed written answer');
 if r is distinct from '{"status":"saved","revision":2}'::jsonb then raise exception 'Draft save failed: %',r;end if;
 if public.save_advanced_grade_draft(a,1,q,2,'stale')->>'status' is distinct from 'conflict' then raise exception 'Stale draft accepted';end if;
 if public.commit_advanced_grades(a,2,false)->>'status' is distinct from 'invalid' then raise exception 'Unconfirmed grading accepted';end if;
 r:=public.commit_advanced_grades(a,2,true);
 if r is distinct from '{"status":"committed","revision":3}'::jsonb then raise exception 'Grade commitment failed: %',r;end if;
 if (public.advanced_grading_detail(a)->>'score')::numeric is distinct from -4::numeric then raise exception 'Negative total lost';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000002","aal":"aal1"}',true);
 if public.my_advanced_scorecard(a) is not null then raise exception 'Committed but unpublished grade exposed';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
 if public.release_advanced_exam_results(e,true) is distinct from 'released' then raise exception 'Graded exam publication failed';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000002","aal":"aal1"}',true);
 if (public.my_advanced_scorecard(a)->>'score')::numeric is distinct from -4::numeric then raise exception 'Published negative result missing';end if;
 r:=public.my_advanced_scope_rank(e,'improvement');
 if r is distinct from '{"rank":2,"participants":2,"exams":2}'::jsonb then raise exception 'Improvement ranking failed: %',r;end if;
end $lifecycle$;
reset role;
rollback;

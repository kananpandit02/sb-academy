-- Disposable CI only: exercise actual candidate functions as authenticated.
begin;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table private.fixture_membership(actor uuid,batch uuid,kind text,primary key(actor,batch));
create or replace function private.assessment_teacher(b uuid) returns boolean language sql stable as $$ select exists(select 1 from private.fixture_membership where actor=auth.uid() and batch=b and kind='educator') $$;
create or replace function private.can_access_advanced_free_exam(e uuid) returns boolean language sql stable as $$ select exists(select 1 from private.advanced_exams x join private.fixture_membership m on m.batch=x.batch_id where x.id=e and m.actor=auth.uid() and m.kind='student') $$;
-- Disposable CI database only; this fixture commits so independent connections can contend.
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
commit;

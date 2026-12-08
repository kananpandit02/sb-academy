begin;
insert into public.profiles values ('00000000-0000-0000-0000-000000000001','student','active'),('00000000-0000-0000-0000-000000000002','student','active');
insert into private.fixture_membership values ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001');
insert into auth.sessions values ('90000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null),('90000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',null);
insert into private.registered_devices(id,user_id,credential_digest,display_label) values ('91000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',repeat('a',64),'CI'),('91000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',repeat('b',64),'CI');
insert into private.device_sessions(session_id,user_id,device_id) values ('90000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','91000000-0000-0000-0000-000000000001'),('90000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','91000000-0000-0000-0000-000000000002');
insert into private.advanced_exams values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',null,'CI exam','published','free',now()-interval '1 hour',now()+interval '1 hour',30,false),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',null,'Second','published','free',now()-interval '1 hour',now()+interval '1 hour',30,false);
insert into private.advanced_exam_questions values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'single','Choose',5,2,'["A","B"]',null,false,false);
insert into private.advanced_exam_keys values ('40000000-0000-0000-0000-000000000001','0');
grant execute on function public.start_advanced_exam(uuid),public.read_advanced_attempt(uuid),public.save_advanced_exam_answers(uuid,integer,jsonb),public.submit_advanced_exam(uuid,integer,jsonb) to authenticated;
set local role authenticated;
do $student$
declare e uuid:='20000000-0000-0000-0000-000000000001'; a uuid; q uuid:='40000000-0000-0000-0000-000000000001'; r jsonb;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.start_advanced_exam(e);raise exception 'Unadmitted start';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal1"}',true);
 a:=public.start_advanced_exam(e);
 if a is null or public.start_advanced_exam(e) is distinct from a then raise exception 'Start not idempotent';end if;
 begin perform public.start_advanced_exam('20000000-0000-0000-0000-000000000002');raise exception 'Second active exam allowed';exception when sqlstate '55000' then null;end;
 r:=public.read_advanced_attempt(a);
 if r->>'id' is distinct from a::text or (r->'questions'->0) ? 'answer_key' or r ? 'score' then raise exception 'Attempt read or privacy failed';end if;
 if public.save_advanced_exam_answers(a,1,jsonb_build_object(q::text,9))->>'status' is distinct from 'invalid' then raise exception 'Invalid option accepted';end if;
 r:=public.save_advanced_exam_answers(a,1,jsonb_build_object(q::text,1));
 if r->>'status' is distinct from 'saved' or r->>'revision' is distinct from '2' then raise exception 'Save failed %',r;end if;
 if public.save_advanced_exam_answers(a,1,jsonb_build_object(q::text,0))->>'status' is distinct from 'conflict' then raise exception 'Stale save accepted';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000002","aal":"aal1"}',true);
 begin perform public.read_advanced_attempt(a);raise exception 'Cross account read';exception when insufficient_privilege then null;end;
 begin perform public.submit_advanced_exam(a,2,null);raise exception 'Cross account submit';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal1"}',true);
 r:=public.submit_advanced_exam(a,2,jsonb_build_object(q::text,1));
 if r is distinct from '{"status":"submitted"}'::jsonb then raise exception 'Submit failed %',r;end if;
 if public.submit_advanced_exam(a,2,null) is distinct from r then raise exception 'Submit retry failed';end if;
 if public.read_advanced_attempt(a)->'questions' is distinct from '[]'::jsonb then raise exception 'Submitted question exposure';end if;
end $student$;
reset role;
do $verify$
begin
 if not exists(select 1 from private.advanced_exam_attempts where score=-2 and submitted_at is not null) then raise exception 'Scoring failed';end if;
end $verify$;
rollback;

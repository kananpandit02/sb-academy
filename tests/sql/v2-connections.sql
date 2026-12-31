-- Disposable local DB only. Requires V1 + V2 migrations and profile creation on signup.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('20000000-1111-4111-8111-100000000001','learner@example.invalid',now()),
 ('20000000-1111-4111-8111-100000000002','reviewer@example.invalid',now());
update public.profiles set role='admin',status='active' where id='20000000-1111-4111-8111-100000000002';
insert into auth.sessions(id,user_id) values ('20000000-1111-4111-8111-100000000003','20000000-1111-4111-8111-100000000002');
insert into public.sb_v1_payment_settings(id,upi_id) values(1,'fixture@invalid')
 on conflict(id) do update set upi_id=excluded.upi_id;
set local role authenticated;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000002","session_id":"20000000-1111-4111-8111-100000000003","aal":"aal2"}';
insert into public.sb_v1_test_series(id,title,category_name,access_type,price_inr,is_published)
values ('20000000-1111-4111-8111-100000000004','Fixture','Class 6','paid',320,true);
insert into public.sb_video_terms(series_id,days) values ('20000000-1111-4111-8111-100000000004',30);
insert into public.sb_video_library(video_id,title) values('sample00001','Pending');
insert into public.sb_video_library(video_id,title,status,placements,package_ids)
values('sample00002','Lesson','published','[{"grade":"6","category":"Maths","chapter":"Intro"}]',
 array['20000000-1111-4111-8111-100000000004']::uuid[]);
update public.sb_v1_section_controls set enabled=false,updated_at=now() where section_key='free_tests';
update public.sb_v1_app_config set support_email='support@example.invalid' where id=1;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 update public.sb_v1_section_controls set enabled=true where section_key='free_tests';
 if found then raise exception 'student changed visibility'; end if;
 if not ((public.sb_student_display()->'hidden') ? 'free_tests') then raise exception 'visibility not applied'; end if;
 if public.sb_student_display()->>'support_email' is distinct from 'support@example.invalid' then raise exception 'contact missing'; end if;
 if public.sb_video_home()->'videos' <> '[]'::jsonb then raise exception 'leaked video'; end if;
 if not (public.sb_video_home()->'catalog' @> '[{"days":30,"count":1}]'::jsonb) then raise exception 'offer missing'; end if;
end $$;
select public.sb_v1_track_click('open_series','web');
select public.sb_v1_track_click('open_series','android');
insert into storage.objects(bucket_id,name,owner_id) values ('payment-proofs',auth.uid()::text||'/local.png',auth.uid()::text);
insert into public.sb_v1_payment_submissions(student_id,series_id,amount_inr,utr_number,screenshot_path)
values(auth.uid(),'20000000-1111-4111-8111-100000000004',320,'000000200001',auth.uid()::text||'/local.png');
do $$ begin
 if jsonb_array_length(public.sb_student_videos())<>0 then raise exception 'pending payment unlocked'; end if;
end $$;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000002","session_id":"20000000-1111-4111-8111-100000000003","aal":"aal2"}';
select public.sb_v1_review_payment(id,true,'fixture') from public.sb_v1_payment_submissions where utr_number='000000200001';
do $$ begin
 if not exists(select from public.sb_v1_click_summary(7) where event_key='open_series' and android_clicks>0 and web_clicks>0)
 then raise exception 'click summary missing'; end if;
end $$;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if public.sb_video_home()#>>'{videos,0,id}' is distinct from 'sample00002' or jsonb_array_length(public.sb_student_videos())<>1
 then raise exception 'approved access missing or pending lesson leaked'; end if;
 if not exists(select from public.sb_my_video_packages() where expires_at=now()+interval '30 days') then raise exception 'expiry'; end if;
end $$;
reset role;
update public.sb_video_terms set starts_at=now()-interval '60 days' where series_id='20000000-1111-4111-8111-100000000004';
update public.sb_v1_student_entitlements set granted_at=now()-interval '40 days' where student_id='20000000-1111-4111-8111-100000000001';
set local role authenticated;
do $$ begin
 if jsonb_array_length(public.sb_student_videos())<>0 then raise exception 'expiry not applied'; end if;
end $$;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000002","session_id":"20000000-1111-4111-8111-100000000003","aal":"aal2"}';
insert into public.sb_video_extensions(student_id,series_id,until_at)
values ('20000000-1111-4111-8111-100000000001','20000000-1111-4111-8111-100000000004',now()+interval '5 days');
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if jsonb_array_length(public.sb_student_videos())<>1 then raise exception 'extension not applied'; end if;
end $$;
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000002","session_id":"20000000-1111-4111-8111-100000000003","aal":"aal2"}';
update public.sb_v1_student_entitlements set is_active=false where student_id='20000000-1111-4111-8111-100000000001';
set local request.jwt.claims='{"sub":"20000000-1111-4111-8111-100000000001","aal":"aal1"}';
do $$ begin
 if jsonb_array_length(public.sb_student_videos())<>0 then raise exception 'revocation not applied'; end if;
end $$;
rollback;

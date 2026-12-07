-- Development only. Signup remains closed. The trusted server must validate
-- purpose-bound OTP verification, input and consent before invoking this RPC.
begin;
create function public.activate_verified_student(p_user_id uuid,p_email text,p_profile jsonb,p_terms_version text,p_privacy_version text,p_marketing boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 account public.profiles%rowtype;
 details public.student_details%rowtype;
begin
 if p_user_id is null or p_email is null or p_profile is null
 or p_terms_version is null or length(trim(p_terms_version)) not between 1 and 80
 or p_privacy_version is null or length(trim(p_privacy_version)) not between 1 and 80
 or p_marketing is null then raise exception 'Invalid onboarding input' using errcode='22023'; end if;
 -- Lock identity first; never promote staff or restore suspended/rejected accounts.
 select * into account from public.profiles where id=p_user_id for update;
 if not found or account.role<>'student' or account.status<>'pending' then return false; end if;
 if not exists(select 1 from auth.users u where u.id=p_user_id
 and lower(trim(u.email))=lower(trim(p_email)) and u.email_confirmed_at is not null)
 then return false; end if;
 details:=jsonb_populate_record(null::public.student_details,p_profile);
 -- Adult-only pilot until a verified guardian consent workflow exists.
 if details.birth_date is null or details.birth_date>(current_date-interval '18 years')::date
 or details.birth_date<date '1900-01-01' then return false; end if;
 if details.academic_level='school' and (nullif(trim(details.class_year),'') is null or nullif(trim(details.board_university),'') is null) then return false; end if;
 if details.academic_level in ('ug','pg') and (nullif(trim(details.degree_specialization),'') is null or nullif(trim(details.class_year),'') is null or nullif(trim(details.board_university),'') is null) then return false; end if;
 if details.academic_level='exam' and nullif(trim(details.target_exam),'') is null then return false; end if;
 insert into public.student_details(student_id,full_name,birth_date,mobile_e164,academic_level,class_year,board_university,institution,degree_specialization,target_exam,teaching_language,learning_goals,learning_format)
 values(p_user_id,trim(details.full_name),details.birth_date,details.mobile_e164,details.academic_level,details.class_year,details.board_university,details.institution,details.degree_specialization,details.target_exam,details.teaching_language,coalesce(details.learning_goals,'{}'::text[]),details.learning_format);
 insert into private.student_consent(student_id,terms_version,privacy_version,marketing_opt_in)
 values(p_user_id,p_terms_version,p_privacy_version,p_marketing);
 update public.profiles set display_name=trim(details.full_name),locale=details.teaching_language,status='active' where id=p_user_id;
 return true;
end;$$;
revoke all on function public.activate_verified_student(uuid,text,jsonb,text,text,boolean) from public,anon,authenticated;
grant execute on function public.activate_verified_student(uuid,text,jsonb,text,text,boolean) to service_role;
commit;

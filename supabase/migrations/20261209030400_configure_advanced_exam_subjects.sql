create table private.advanced_subject_taxonomy(
 code text primary key check(code~'^[a-z][a-z0-9-]{0,63}$'),
 name_en text not null, name_bn text not null, name_hi text not null
);
alter table private.advanced_subject_taxonomy enable row level security;
revoke all on private.advanced_subject_taxonomy from public,anon,authenticated;
insert into private.advanced_subject_taxonomy values
 ('mathematics','Mathematics','গণিত','गणित'),
 ('algebra','Algebra','বীজগণিত','बीजगणित'),
 ('geometry','Geometry','জ্যামিতি','ज्यामिति'),
 ('calculus','Calculus','ক্যালকুলাস','कलन'),
 ('number-theory','Number theory','সংখ্যাতত্ত্ব','संख्या सिद्धांत'),
 ('probability','Probability','সম্ভাবনা','प्रायिकता'),
 ('statistics','Statistics','পরিসংখ্যান','सांख्यिकी'),
 ('discrete-mathematics','Discrete mathematics','বিচ্ছিন্ন গণিত','विविक्त गणित');

create table private.advanced_exam_subject_audit(
 id bigint generated always as identity primary key,
 exam_id uuid not null references private.advanced_exams(id),
 educator_id uuid not null references public.profiles(id),
 old_subject text,
 new_subject text not null references private.advanced_subject_taxonomy(code),
 changed_at timestamptz not null default clock_timestamp()
);
alter table private.advanced_exam_subject_audit enable row level security;
revoke all on private.advanced_exam_subject_audit from public,anon,authenticated;

create function public.advanced_exam_subject_options(p_exam uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare exam private.advanced_exams%rowtype;
begin
 perform private.exam_auth_session();
 select * into exam from private.advanced_exams e
 where e.id=p_exam and private.assessment_teacher(e.batch_id);
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 return jsonb_build_object('current',(select subject from private.advanced_exam_subjects where exam_id=p_exam),
 'locked',exam.results_released_at is not null or exam.lifecycle='archived',
 'choices',(select jsonb_agg(jsonb_build_object('code',code,'en',name_en,'bn',name_bn,'hi',name_hi) order by name_en)
 from private.advanced_subject_taxonomy));
end $$;

create function public.set_advanced_exam_subject(p_exam uuid,p_expected text,p_subject text)
returns text language plpgsql security definer set search_path='' as $$
declare exam private.advanced_exams%rowtype; actor uuid; previous text;
begin
 perform private.exam_auth_session();
 actor:=private.require_academic_educator();
 select * into exam from private.advanced_exams e
 where e.id=p_exam and private.assessment_teacher(e.batch_id) for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if exam.results_released_at is not null or exam.lifecycle='archived' then return 'locked';end if;
 select subject into previous from private.advanced_exam_subjects where exam_id=p_exam;
 if previous is distinct from p_expected then return 'conflict';end if;
 if p_subject is null or length(p_subject)>64 or not exists(
 select 1 from private.advanced_subject_taxonomy where code=p_subject) then return 'invalid';end if;
 if previous=p_subject then return 'updated';end if;
 insert into private.advanced_exam_subjects(exam_id,subject) values(p_exam,p_subject)
 on conflict(exam_id) do update set subject=excluded.subject;
 insert into private.advanced_exam_subject_audit(exam_id,educator_id,old_subject,new_subject)
 values(p_exam,actor,previous,p_subject);
 return 'updated';
end $$;
revoke all on function public.advanced_exam_subject_options(uuid),public.set_advanced_exam_subject(uuid,text,text)
 from public,anon,authenticated;
grant execute on function public.advanced_exam_subject_options(uuid),public.set_advanced_exam_subject(uuid,text,text) to authenticated;

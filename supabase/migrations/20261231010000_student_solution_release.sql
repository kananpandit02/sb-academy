alter table public.sb_v1_tests add column solutions_released boolean not null default false;
grant update(solutions_released) on public.sb_v1_tests to authenticated;

-- Only return the owner's submitted answers after staff release the paper.
create function private.sb_v1_review(p_attempt uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id', q.id,'prompt',q.prompt,'topic',q.topic,'options',q.options,
   'chosen',v.selected_index,'correct',q.correct_index,'explanation',q.explanation
 ) order by q.sort_order,q.id),'[]'::jsonb)
 from public.sb_v1_attempts a
 join public.sb_v1_tests t on t.id=a.test_id
 join public.sb_v1_attempt_answers v on v.attempt_id=a.id
 join public.sb_v1_questions q on q.id=v.question_id and q.test_id=t.id
 where a.id=p_attempt and a.student_id=auth.uid() and a.status='submitted'
   and t.solutions_released and private.sb_v1_allowed()
$$;
create function public.sb_v1_review(p_attempt uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.sb_v1_review(p_attempt)
$$;
revoke all on function private.sb_v1_review(uuid), public.sb_v1_review(uuid) from public,anon;
grant execute on function private.sb_v1_review(uuid), public.sb_v1_review(uuid) to authenticated;

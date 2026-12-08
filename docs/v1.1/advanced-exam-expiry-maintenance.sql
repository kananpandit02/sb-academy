-- Candidate after attachment and grading foundations.
begin;
create function public.sb_finalize_expired_advanced_attempts() returns integer language plpgsql security definer set search_path='' as $$
declare t record; n integer:=0;
begin
 for t in select id from private.advanced_exam_attempts where submitted_at is null and deadline<=clock_timestamp() order by deadline limit 25 for update skip locked loop
 perform private.finalize_advanced_attempt(t.id);n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.sb_finalize_expired_advanced_attempts() from public,anon,authenticated,service_role;
commit;

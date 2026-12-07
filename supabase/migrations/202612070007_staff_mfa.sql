begin;
-- Profile self-read remains available for MFA onboarding. Existing permissive
-- policies still determine resource access; these restrictive policies add a gate.
create policy staff_mfa_course on public.courses as restrictive for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (p.role='student' or coalesce((select auth.jwt())->>'aal','')='aal2'))
);
create policy staff_mfa_assignment on public.course_educators as restrictive for select to authenticated using (
 coalesce((select auth.jwt())->>'aal','')='aal2'
);
create policy staff_mfa_batch on public.batches as restrictive for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (p.role='student' or coalesce((select auth.jwt())->>'aal','')='aal2'))
);
create policy staff_mfa_registration on public.registration_requests as restrictive for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (p.role='student' or (p.status='active' and coalesce((select auth.jwt())->>'aal','')='aal2')))
);
-- No new grants, privileged writes or roles. Service-role callers bypass RLS
-- and must independently authorize the actor and resource.
commit;

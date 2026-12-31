-- Isolated fixture only. The two synthetic users and JWT helpers come from the local test harness.
begin;
set local role authenticated;
set local test.uid='00000000-0000-4000-8000-000000000001';
set local test.aal='aal2';
select public.sb_admin_team('invite',null,'Member@example.test');
do $$begin
 assert public.sb_admin_team('list')->0->>'status'='invited';
 begin perform public.sb_admin_team('accept'); raise exception 'accepted by owner';
 exception when others then if sqlerrm='accepted by owner' then raise; end if; end;
end$$;
set local test.uid='00000000-0000-4000-8000-000000000002';
set local test.aal='aal1';
do $$begin
 assert public.sb_admin_team('mine')='"invited"';
 begin perform public.sb_admin_team('accept'); raise exception 'accepted without MFA';
 exception when insufficient_privilege then null; end;
end$$;
set local test.aal='aal2';
select public.sb_admin_team('accept');
do $$begin
 assert public.sb_admin_team('mine')='"member"';
 begin perform public.sb_admin_team('list'); raise exception 'member saw list';
 exception when insufficient_privilege then null; end;
 begin perform public.sb_admin_team('remove','00000000-0000-4000-8000-000000000001'); raise exception 'member removed owner';
 exception when insufficient_privilege then null; end;
end$$;
set local test.uid='00000000-0000-4000-8000-000000000001';
do $$declare m uuid:='00000000-0000-4000-8000-000000000002';begin
 perform public.sb_admin_team('disable',m);
 assert public.sb_admin_team('list')->0->>'status'='disabled';
 perform public.sb_admin_team('enable',m);
 assert public.sb_admin_team('list')->0->>'status'='active';
 perform public.sb_admin_team('remove',m);
 assert public.sb_admin_team('list')='[]';
end$$;
set local test.aal='aal1';
do $$begin
 begin perform public.sb_admin_team('invite',null,'member@example.test'); raise exception 'owner bypassed MFA';
 exception when insufficient_privilege then null; end;
end$$;
set local test.aal='aal2';
select public.sb_admin_team('invite',null,'member@example.test');
reset role;
update private.sb_team set changed_at=now()-interval '8 days';
set local role authenticated;
set local test.uid='00000000-0000-4000-8000-000000000002';
do $$begin
 assert public.sb_admin_team('mine')='"none"';
 begin perform public.sb_admin_team('accept'); raise exception 'expired invitation accepted';
 exception when others then if sqlerrm<>'Invalid team transition' then raise; end if; end;
end$$;
reset role;
insert into public.account_role_memberships(user_id,role) values('00000000-0000-4000-8000-000000000002','super_admin');
set local role authenticated;
set local test.uid='00000000-0000-4000-8000-000000000001';
do $$begin
 assert public.sb_admin_team('list')='[]';
 begin perform public.sb_admin_team('remove','00000000-0000-4000-8000-000000000002'); raise exception 'removed another owner';
 exception when others then if sqlerrm<>'Ineligible account' then raise; end if; end;
end$$;
rollback;

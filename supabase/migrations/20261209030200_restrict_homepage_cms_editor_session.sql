alter policy homepage_staff_history_read on public.homepage_versions using(
 (select auth.jwt()->>'aal')='aal2'
 and (select private.has_admitted_session())
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active'
 and private.workspace_role(p.role) in ('admin','super_admin'))
);

-- Only the trusted server can submit an editor identity and device digest.
create function private.require_homepage_editor(
 p_actor uuid,p_session uuid,p_digest text,p_workspace public.account_role
) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_workspace is null or p_workspace not in ('admin','super_admin')
 or private.is_admitted_device_session(p_actor,p_session,p_digest) is distinct from true then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 perform 1 from public.profiles p join auth.users u on u.id=p.id
 join auth.sessions s on s.user_id=p.id and s.id=p_session
 where p.id=p_actor and p.status='active' and u.email_confirmed_at is not null
 and s.aal='aal2' and (s.not_after is null or s.not_after>statement_timestamp())
 and (p.role=p_workspace or exists(select 1 from public.account_role_memberships m
 where m.user_id=p.id and m.role=p_workspace)) for share of p;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
end $$;
revoke all on function private.require_homepage_editor(uuid,uuid,text,public.account_role) from public,anon,authenticated;
grant execute on function private.require_homepage_editor(uuid,uuid,text,public.account_role) to service_role;

create function public.sb_save_homepage_draft(
 p_actor uuid,p_session uuid,p_digest text,p_workspace public.account_role,p_locale text,p_content jsonb
) returns uuid language plpgsql security invoker set search_path='' as $$
declare version uuid;
begin
 perform private.require_homepage_editor(p_actor,p_session,p_digest,p_workspace);
 if p_locale is null or p_locale not in ('en','bn','hi') or p_content is null
 or jsonb_typeof(p_content)<>'object' or p_content->>'schemaVersion' is distinct from '1'
 or jsonb_typeof(p_content->'sections') is distinct from 'array'
 or octet_length(p_content::text)>262144 then raise exception 'Invalid content' using errcode='22023';end if;
 if jsonb_array_length(p_content->'sections')>40 then raise exception 'Too many sections' using errcode='22023';end if;
 insert into public.homepage_versions(locale,content,created_by) values(p_locale,p_content,p_actor) returning id into version;
 return version;
end $$;

create function public.sb_publish_homepage(
 p_actor uuid,p_session uuid,p_digest text,p_workspace public.account_role,p_locale text,p_version uuid,p_expected_version uuid
) returns boolean language plpgsql security invoker set search_path='' as $$
declare previous uuid;
begin
 perform private.require_homepage_editor(p_actor,p_session,p_digest,p_workspace);
 if p_locale is null or p_locale not in ('en','bn','hi') or p_version is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('sb-homepage:'||p_locale,0));
 select version_id into previous from public.homepage_publications where locale=p_locale;
 if previous is distinct from p_expected_version then return false;end if;
 if not exists(select 1 from public.homepage_versions where id=p_version and locale=p_locale) then return false;end if;
 if previous=p_version then return true;end if;
 insert into public.homepage_publications(locale,version_id,published_at) values(p_locale,p_version,clock_timestamp())
 on conflict(locale) do update set version_id=excluded.version_id,published_at=excluded.published_at;
 insert into private.homepage_publication_audit(locale,old_version_id,new_version_id,actor_id)
 values(p_locale,previous,p_version,p_actor);
 return true;
end $$;

revoke all on function public.sb_save_homepage_draft(uuid,text,jsonb),public.sb_publish_homepage(uuid,text,uuid,uuid)
 from public,anon,authenticated,service_role;
revoke all on function public.sb_save_homepage_draft(uuid,uuid,text,public.account_role,text,jsonb),
 public.sb_publish_homepage(uuid,uuid,text,public.account_role,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.sb_save_homepage_draft(uuid,uuid,text,public.account_role,text,jsonb),
 public.sb_publish_homepage(uuid,uuid,text,public.account_role,text,uuid,uuid) to service_role;

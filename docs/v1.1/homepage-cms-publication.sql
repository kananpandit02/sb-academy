-- Candidate only. Requires homepage-cms-foundation.sql.
-- Trusted server must validate content using parseHomepageContent before saving.
begin;
create function public.sb_save_homepage_draft(p_actor uuid,p_locale text,p_content jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
 perform 1 from public.profiles where id=p_actor and status='active' and role in ('admin','super_admin') for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_locale is null or p_locale not in ('en','bn','hi') or p_content is null
 or jsonb_typeof(p_content)<>'object' or p_content->>'schemaVersion' is distinct from '1'
 or jsonb_typeof(p_content->'sections') is distinct from 'array'
 or octet_length(p_content::text)>262144 then raise exception 'Invalid content' using errcode='22023';end if;
 if jsonb_array_length(p_content->'sections')>40 then raise exception 'Too many sections' using errcode='22023';end if;
 insert into public.homepage_versions(locale,content,created_by) values(p_locale,p_content,p_actor) returning id into v_id;
 return v_id;
end;$$;
create function public.sb_publish_homepage(p_actor uuid,p_locale text,p_version uuid,p_expected_version uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare previous uuid;
begin
 perform 1 from public.profiles where id=p_actor and status='active' and role in ('admin','super_admin') for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_locale is null or p_locale not in ('en','bn','hi') or p_version is null then return false;end if;
 -- Serialize publication per locale, including first publication.
 perform pg_advisory_xact_lock(hashtextextended('sb-homepage:'||p_locale,0));
 select version_id into previous from public.homepage_publications where locale=p_locale;
 if previous is distinct from p_expected_version then return false;end if;
 if not exists(select 1 from public.homepage_versions where id=p_version and locale=p_locale) then return false;end if;
 if previous=p_version then return true;end if;
 insert into public.homepage_publications(locale,version_id,published_at) values(p_locale,p_version,clock_timestamp())
 on conflict(locale) do update set version_id=excluded.version_id,published_at=excluded.published_at;
 insert into private.homepage_publication_audit(locale,old_version_id,new_version_id,actor_id) values(p_locale,previous,p_version,p_actor);
 return true;
end;$$;
revoke all on function public.sb_save_homepage_draft(uuid,text,jsonb),public.sb_publish_homepage(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.sb_save_homepage_draft(uuid,text,jsonb),public.sb_publish_homepage(uuid,text,uuid,uuid) to service_role;
grant select,insert on public.homepage_versions to service_role;
grant select,insert,update on public.homepage_publications to service_role;
grant usage on schema private to service_role;
grant insert on private.homepage_publication_audit to service_role;
grant usage on sequence private.homepage_publication_audit_id_seq to service_role;
-- Trusted server must derive p_actor from verified identity, require AAL2,
-- validate the selected version again before publish (including rollback).
-- Service credentials must never reach a browser. No client writes granted.
commit;

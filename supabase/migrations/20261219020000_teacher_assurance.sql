begin;
create table liveschool_internal.teacher_security(
 version bigint generated always as identity primary key, mandatory boolean not null,
 actor uuid not null, changed timestamptz not null default clock_timestamp());
alter table liveschool_internal.teacher_security enable row level security;
revoke all on liveschool_internal.teacher_security from public,anon,authenticated;
create trigger immutable_security before update or delete on liveschool_internal.teacher_security for each row execute function finance.immutable();

create function liveschool_internal.assured() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'aal'='aal2',false)
 and exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified' and factor_type='totp')
$$;
create function public.teacher_mfa_policy() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select mandatory from liveschool_internal.teacher_security order by version desc limit 1),false)
$$;
create function public.set_teacher_mfa(p_required boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_required is null or not liveschool_internal.assured() or not liveschool_internal.has_active_role(auth.uid(),array['admin']) then return false; end if;
 perform pg_advisory_xact_lock(72016);
 if public.teacher_mfa_policy()<>p_required then
 insert into liveschool_internal.teacher_security(mandatory,actor) values(p_required,auth.uid());
 end if;
 return true;
end $$;
create function liveschool_internal.assurance_ok() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is null or liveschool_internal.assured() or not (
 exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified' and factor_type='totp')
 or (public.teacher_mfa_policy() and exists(select from public.account_roles where user_id=auth.uid() and role_code='teacher')))
$$;
create function public.require_assurance() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not liveschool_internal.assurance_ok() then raise exception 'teacher_mfa_required' using errcode='42501'; end if;
end $$;
revoke all on function liveschool_internal.assured(),liveschool_internal.assurance_ok(),public.require_assurance(),public.teacher_mfa_policy(),public.set_teacher_mfa(boolean) from public,anon,authenticated;
grant execute on function liveschool_internal.assurance_ok(),public.teacher_mfa_policy(),public.set_teacher_mfa(boolean) to authenticated;
grant execute on function public.require_assurance() to anon,authenticated,service_role;
create policy teacher_factor_storage on storage.objects as restrictive for all to authenticated
 using(liveschool_internal.assurance_ok()) with check(liveschool_internal.assurance_ok());
create policy teacher_factor_realtime on realtime.messages as restrictive for all to authenticated
 using(liveschool_internal.assurance_ok()) with check(liveschool_internal.assurance_ok());
do $$ begin
 if exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x
 where s.setrole in (0,'authenticator'::regrole) and x like 'pgrst.db_pre_request=%')
 then raise exception 'Review existing PostgREST hook before installation'; end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.require_assurance';
notify pgrst,'reload config';
commit;

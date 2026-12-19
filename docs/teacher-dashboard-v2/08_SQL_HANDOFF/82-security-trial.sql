begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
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


set local lock_timeout='3s';
create table liveschool_internal.account_transition (
  target uuid primary key, actor uuid not null, request_id uuid unique not null,
  operation text not null check(operation in ('deactivate','reactivate')),
  started_at timestamptz not null default clock_timestamp(), retryable boolean not null default false
);
alter table liveschool_internal.account_transition enable row level security;
revoke all on liveschool_internal.account_transition from public,anon,authenticated,service_role;

-- Only the server may supply an actor. Recheck the actor under lock on both calls.
create function public.transition_account(p_actor uuid,p_target uuid,p_request uuid,p_action text,p_step text)
returns text language plpgsql security definer set search_path='' as $$
declare
  item liveschool_internal.account_transition%rowtype;
  current_status text;
  outcome text;
  banned boolean;
  clear_sessions boolean;
begin
  if p_actor is null or p_target is null or p_actor=p_target or p_request is null
    or p_action is null or p_action not in ('deactivate','reactivate')
    or p_step is null or p_step not in ('begin','verify','failed') then return 'denied'; end if;
  perform 1 from public.profiles where user_id in (p_actor,p_target) order by user_id for update;
  perform 1 from public.account_roles where user_id in (p_actor,p_target) order by user_id for share;
  if not exists (select from public.profiles p join public.account_roles r using(user_id)
      join auth.users u on u.id=p.user_id where p.user_id=p_actor and p.status='active'
      and r.role_code='admin' and u.deleted_at is null and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=now()))
    or exists(select from public.account_roles where user_id=p_target and role_code::text='owner')
    then return 'denied'; end if;
  select status into current_status from public.profiles where user_id=p_target;
  if current_status is null or current_status not in ('active','disabled') then return 'denied'; end if;
  select * into item from liveschool_internal.account_transition where target=p_target for update;
  if p_step='begin' then
    if item.target is not null and ((item.operation<>p_action and p_action='reactivate') or
      (not item.retryable and item.started_at>clock_timestamp()-interval '5 minutes')) then return 'busy'; end if;
    if p_action='reactivate' and current_status<>'disabled' then return 'denied'; end if;
    if p_action='deactivate' and current_status='active' then
      update public.profiles set status='disabled' where user_id=p_target;
    end if;
    delete from liveschool_internal.account_transition where target=p_target;
    insert into liveschool_internal.account_transition(target,actor,request_id,operation)
      values(p_target,p_actor,p_request,p_action);
    outcome:='pending';
  else
    if item.request_id is distinct from p_request or item.operation<>p_action or item.actor<>p_actor
       or current_status<>'disabled' or item.retryable then return 'stale'; end if;
    select coalesce(banned_until>clock_timestamp(),false) into banned from auth.users
      where id=p_target and deleted_at is null for update;
    clear_sessions:=not exists(select from auth.sessions where user_id=p_target)
      and not exists(select from auth.refresh_tokens where user_id=p_target::text and revoked is not true);
    outcome:=case when p_step='failed' then 'auth-error'
      when banned is distinct from (p_action='deactivate') then 'auth-mismatch'
      when not clear_sessions then 'sessions-pending' else 'complete' end;
    if outcome='complete' then
      if p_action='reactivate' then
        update public.profiles set status='active' where user_id=p_target;
      end if;
      delete from liveschool_internal.account_transition where target=p_target;
    else
      update liveschool_internal.account_transition set retryable=true where target=p_target;
    end if;
  end if;
  insert into public.account_lifecycle_audit(actor_id,account_id,action,reason)
    values(p_actor,p_target,p_action,p_request::text||':'||outcome);
  return outcome;
end $$;
revoke all on function public.transition_account(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.transition_account(uuid,uuid,uuid,text,text) to service_role;
revoke update,delete,truncate on public.account_lifecycle_audit from public,anon,authenticated,service_role;

-- Restrictive policies intersect existing visibility and never grant access.
create function liveschool_internal.active_request_account() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.profiles where user_id=auth.uid() and status='active')
    and exists(select from auth.sessions s where s.user_id=auth.uid()
      and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id'))
$$;
revoke all on function liveschool_internal.active_request_account() from public,anon;
grant execute on function liveschool_internal.active_request_account() to authenticated;
-- Preserve the existing MFA hook and its grants. Never install a different pre-request hook.
do $$ begin
  if to_regprocedure('public.require_assurance()') is null or
     to_regprocedure('liveschool_internal.assurance_ok()') is null then
    raise exception 'teacher_assurance_required';
  end if;
end $$;
create or replace function public.require_assurance() returns void language plpgsql stable security definer set search_path='' as $$
begin
  if exists(select from public.profiles where user_id=auth.uid() and status='disabled') then
    raise exception 'account_disabled' using errcode='42501';
  end if;
  if auth.uid() is not null and not liveschool_internal.active_request_account() then
    raise exception 'account_session_inactive' using errcode='42501';
  end if;
  if not liveschool_internal.assurance_ok() then
    raise exception 'teacher_mfa_required' using errcode='42501';
  end if;
end $$;
do $$
declare t record;
begin
  for t in select n.nspname,c.relname from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where c.relkind in ('r','p') and c.relrowsecurity and
    ((n.nspname='public' and c.relname in ('profiles','account_roles','guardian_links','teacher_profiles'))
      or (n.nspname='storage' and c.relname='objects')
      or (n.nspname='realtime' and c.relname='messages'))
  loop
    execute format('create policy live_account_required on %I.%I as restrictive for all to authenticated
      using ((select liveschool_internal.active_request_account()))
      with check ((select liveschool_internal.active_request_account()))',t.nspname,t.relname);
  end loop;
end $$;
revoke all on liveschool_internal.teacher_security from service_role;
revoke all on sequence liveschool_internal.teacher_security_version_seq from public,anon,authenticated,service_role;
revoke all on function public.set_teacher_mfa(boolean),public.teacher_mfa_policy(),liveschool_internal.assured(),liveschool_internal.assurance_ok(),liveschool_internal.active_request_account() from service_role;
do $verify$
begin
 if not exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole='authenticator'::regrole and x='pgrst.db_pre_request=public.require_assurance')
 or (select count(*) from pg_policies where policyname='live_account_required' and permissive='RESTRICTIVE')<>6
 or (select count(*) from pg_policies where policyname in ('teacher_factor_realtime','teacher_factor_storage') and permissive='RESTRICTIVE')<>2
 or not has_function_privilege('service_role','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('authenticated','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('anon','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('anon','public.set_teacher_mfa(boolean)','execute')
 or not has_function_privilege('authenticated','public.teacher_mfa_policy()','execute')
 or exists(select from unnest(array['authenticated','anon','service_role']) r where has_table_privilege(r,'public.account_lifecycle_audit','update,delete,truncate'))
 or (select count(*) from public.account_lifecycle_audit)<>12
 then raise exception 'Unexpected auth state'; end if;
end $verify$;
set local role anon;
select public.require_assurance();
reset role;
set local role authenticated;
do $test$
begin
 if liveschool_internal.active_request_account() or public.teacher_mfa_policy() then raise exception 'Invalid session/default'; end if;
end $test$;
reset role;
notify pgrst,'reload config';
rollback;
select to_regprocedure('public.require_assurance()') is null and not exists(select from pg_policies where policyname='live_account_required') and not exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole='authenticator'::regrole and x like 'pgrst.db_pre_request=%') as rolled_back;

begin;
set local lock_timeout='4s';
-- Keep the original service-only conversion of a new learner profile.
set local statement_timeout='15s';
do $pre$
begin
 if (select md5(prosrc) from pg_proc where oid='public.assign_created_account_role(uuid,text)'::regprocedure) is distinct from '79e9d29d6863106ec12c7fe7e096156f' then raise exception 'Assignment definition changed'; end if;
end $pre$;
create or replace function public.assign_created_account_role(account_id uuid, assigned_role text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if account_id is null or assigned_role is null or assigned_role not in
    ('student','parent','teacher','support','manager','admin','customer_service') then
    return false;
  end if;
  perform 1 from public.account_roles where user_id=account_id for update;
  if (select count(*) from public.account_roles where user_id=account_id)<>1 then
    return false;
  end if;
  update public.account_roles set role_code=assigned_role
    where user_id=account_id and role_code in ('student','parent');
  return found;
end $$;
revoke all on function public.assign_created_account_role(uuid,text) from public,anon,authenticated;
grant execute on function public.assign_created_account_role(uuid,text) to service_role;
do $check$
declare f regprocedure:='public.assign_created_account_role(uuid,text)'::regprocedure;
begin
 if not (select not prosecdef and position('customer_service' in prosrc)>0 and prorettype='boolean'::regtype from pg_proc where oid=f)
 or has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or not has_function_privilege('service_role',f,'execute')
 or not has_column_privilege('service_role','public.account_roles','role_code','update') or has_column_privilege('service_role','public.account_roles','user_id','update')
 or (select count(*) from public.account_roles)<>30 or not exists(select from public.roles where code='customer_service')
 or not exists(select from pg_trigger where tgrelid='public.account_roles'::regclass and tgname='protect_last_admin_update' and tgenabled='O')
 then raise exception 'Role verification failed'; end if;
end $check$;
rollback;
select md5(prosrc)='79e9d29d6863106ec12c7fe7e096156f' as rolled_back from pg_proc where oid='public.assign_created_account_role(uuid,text)'::regprocedure;

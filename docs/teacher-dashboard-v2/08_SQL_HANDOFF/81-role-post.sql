begin read only;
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
select md5(prosrc) body,proacl from pg_proc where oid='public.assign_created_account_role(uuid,text)'::regprocedure;
rollback;

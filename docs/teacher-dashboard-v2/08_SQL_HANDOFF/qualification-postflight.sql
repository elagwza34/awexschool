begin read only;
do $check$
declare fn regprocedure:='public.assign_created_account_role(uuid,text)'::regprocedure;
begin
 if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
  or not has_function_privilege('service_role',fn,'execute')
  or (select prosecdef from pg_proc where oid=fn)
  or position('''customer_service''' in pg_get_functiondef(fn))=0 then
   raise exception 'Unexpected role provisioning function or grants';
 end if;
end $check$;
select role_code,count(*) as accounts from public.account_roles group by role_code order by role_code;
rollback;

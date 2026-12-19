do $$
begin
  if (select count(*) from auth.users) <> 3
    or (select count(*) from public.profiles) <> 3
    or (select count(*) from public.account_roles where role_code='admin') <> 1
    or not (select relrowsecurity from pg_class where oid='public.account_lifecycle_audit'::regclass)
    or has_function_privilege('authenticated','liveschool_internal.protect_last_admin_update()','EXECUTE')
  then raise exception 'restore lost data or privileges'; end if;
  begin
    update public.account_roles set role_code='student' where role_code='admin';
    raise exception 'guard missing after restore';
  exception when check_violation then null;
  end;
end $$;

begin;
\ir auto-group-setup.sql
do $$
declare u uuid:=md5('other')::uuid; f regprocedure:='public.assign_created_account_role(uuid,text)'::regprocedure;
begin
  assert not has_function_privilege('anon',f,'execute');
  assert not has_function_privilege('authenticated',f,'execute');
  assert has_function_privilege('service_role',f,'execute');
  assert not assign_created_account_role(u,'owner');
  assert not assign_created_account_role(u,null);
  assert not assign_created_account_role(gen_random_uuid(),'customer_service');
  assert not assign_created_account_role(md5('admin')::uuid,'customer_service');
  assert not assign_created_account_role(md5('teacher')::uuid,'customer_service');
end $$;
-- reporting024 uses a stripped-down accounts table. Mirror the two grants in
-- 20261124010000 and the archived catalog, confined to this rolled-back fixture.
grant select, update(role_code) on public.account_roles to service_role;
set local role service_role;
do $$
declare u uuid:=md5('other')::uuid;
begin
  assert current_user='service_role';
  assert not has_table_privilege(current_user,'public.account_roles','update');
  assert not has_column_privilege(current_user,'public.account_roles','user_id','update');
  assert assign_created_account_role(u,'customer_service');
  assert not assign_created_account_role(u,'admin');
  assert not assign_created_account_role(u,'customer_service');
  assert (select role_code='customer_service' from public.account_roles where user_id=u);
end $$;
reset role;
rollback;
\echo PASS customer service provisioning and role preservation

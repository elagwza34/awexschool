select tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger
where tgrelid='public.account_roles'::regclass and tgname='protect_last_admin_update';
select rolname,has_function_privilege(rolname,'liveschool_internal.protect_last_admin_update()','execute') as can_call
from pg_roles where rolname in ('anon','authenticated','service_role');
select count(*) as active_admins from public.account_roles r join public.profiles p using(user_id)
where r.role_code='admin' and p.status='active';
select count(*) as eligible_admins from public.account_roles r
join public.profiles p using(user_id) join auth.users u on u.id=r.user_id
where r.role_code='admin' and p.status='active' and u.deleted_at is null
and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=statement_timestamp());
select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
where conrelid in ('public.account_roles'::regclass,'public.profiles'::regclass);
select grantee,table_name,column_name,privilege_type from information_schema.column_privileges
where table_schema='public' and table_name in ('profiles','account_roles')
and grantee in ('anon','authenticated','service_role') order by 1,2,3,4;
select grantee,table_name,privilege_type from information_schema.table_privileges
where table_schema='public' and table_name in ('profiles','account_roles')
and grantee in ('anon','authenticated','service_role') order by 1,2,3;
select tgrelid::regclass,tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger
where tgrelid in ('public.account_roles'::regclass,'public.profiles'::regclass) and not tgisinternal;

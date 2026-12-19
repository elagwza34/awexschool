select md5(prosrc) previous,proacl,prosecdef,pg_get_function_identity_arguments(oid) args,
(select array_agg(pg_get_constraintdef(oid)) from pg_constraint where conrelid='public.account_roles'::regclass) constraints,
(select array_agg(tgname) from pg_trigger where tgrelid='public.account_roles'::regclass and not tgisinternal) triggers,
(select count(*) from public.account_roles) role_rows,
exists(select from public.roles where code='customer_service') as role_exists,
has_column_privilege('service_role','public.account_roles','role_code','update') can_set,
has_column_privilege('service_role','public.account_roles','user_id','update') can_reassign,
to_regclass('liveschool_internal.teacher_exports') exports
from pg_proc where oid='public.assign_created_account_role(uuid,text)'::regprocedure;

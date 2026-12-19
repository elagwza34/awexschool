begin read only;
select p.oid::regprocedure, p.prosecdef, md5(replace(pg_get_functiondef(p.oid),chr(13),'')) as definition_hash,
 has_function_privilege('authenticated',p.oid,'execute') as signed_in,
 has_function_privilege('anon',p.oid,'execute') as anonymous,
 has_function_privilege('service_role',p.oid,'execute') as backend
from pg_proc p where p.oid=to_regprocedure('public.assign_created_account_role(uuid,text)');
select role_code,count(*) as accounts from public.account_roles group by role_code order by role_code;
rollback;

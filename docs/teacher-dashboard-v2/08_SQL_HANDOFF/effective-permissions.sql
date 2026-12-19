select array(select attname from pg_attribute where attrelid='public.course_assignment_submissions'::regclass and attnum>0 and not attisdropped and has_column_privilege('service_role',attrelid,attnum,'UPDATE') order by 1) as writable,
exists(select from pg_trigger where tgrelid='public.course_assignment_submissions'::regclass and tgname='guard_assignment_submission_archive' and tgenabled in ('O','A')) as guarded,
array(select distinct polcmd from pg_policy where polrelid='public.remedial_join_requests'::regclass order by 1) as cmds,
has_table_privilege('service_role','public.account_roles','select') as roles_read,
has_column_privilege('service_role','public.account_roles','role_code','update') as code_write,
has_column_privilege('service_role','public.account_roles','user_id','update') as id_write;
with expected(tbl,role_name,privilege,wanted) as (
select t,'service_role',v,t='course_assignments' from unnest(array['course_assignments','course_assignment_submissions']) t cross join unnest(array['DELETE','UPDATE']) v
union all select 'remedial_join_requests','authenticated',v,v in ('SELECT','INSERT','UPDATE') from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) v
)
select tbl,role_name,privilege,wanted,has_table_privilege(role_name,('public.'||tbl)::regclass,privilege) actual,
case when privilege='UPDATE' then has_any_column_privilege(role_name,('public.'||tbl)::regclass,privilege) end as column_access,
(select relrowsecurity from pg_class where oid=('public.'||tbl)::regclass) as rls
from expected order by 1,3;

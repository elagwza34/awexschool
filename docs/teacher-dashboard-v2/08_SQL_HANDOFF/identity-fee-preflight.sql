begin read only;
select current_database(), current_user, current_setting('server_version');
select to_regprocedure('public.confirm_execution(uuid)'), to_regprocedure('public.teacher_accept_agreement(uuid)'), to_regprocedure('public.submit_teacher_profile(text,text,text)');
select column_name,data_type from information_schema.columns where table_schema='public' and table_name='teacher_profiles' and column_name in ('full_name','experience_years','portrait_path','onboarding_details');
select count(*) as ambiguous_classes from (select remedial_id from finance.offers where remedial_id is not null group by remedial_id having count(distinct course)>1) q;
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),md5(pg_get_functiondef(p.oid)),p.proacl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','liveschool_internal','finance') and p.prokind='f' order by 1,2,3;
commit;

begin read only;
set local statement_timeout='10s';
select relrowsecurity,has_table_privilege('authenticated',oid,'select') can_read,
 has_table_privilege('authenticated',oid,'insert,update,delete') can_write,
 has_table_privilege('anon',oid,'select') anonymous_read from pg_class where oid='public.course_editions'::regclass;
select policyname,qual from pg_policies where schemaname='public' and tablename='course_editions';
select p.oid::regprocedure,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'execute') anonymous_exec,
 has_function_privilege('authenticated',p.oid,'execute') session_exec,md5(replace(p.prosrc,chr(13),'')) body_md5
from pg_proc p where p.oid in (
 'public.selected_exam_results(uuid)'::regprocedure,'public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean)'::regprocedure,
 'public.decide_course_edition(uuid,text,text,bigint,integer)'::regprocedure,'public.assign_course_draft(uuid,text,text,text,text,text)'::regprocedure,
 'finance.access_allowed(uuid,uuid,uuid)'::regprocedure,'public.finance_calculate_earning(uuid,uuid,uuid)'::regprocedure);
select tgname,tgenabled from pg_trigger where tgrelid='public.courses'::regclass and tgname='protect_course_publication';
select count(*) as editions_before_first_write from public.course_editions;
rollback;

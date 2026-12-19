begin read only;
select relrowsecurity,has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE,TRUNCATE') session_write
from pg_class where oid='finance.period_closures'::regclass;
select tgname,tgenabled from pg_trigger where tgrelid in ('finance.postings'::regclass,'finance.orders'::regclass,
'finance.period_closures'::regclass,'public.remedial_memberships'::regclass) and not tgisinternal order by tgname;
select p.oid::regprocedure,proconfig,prosecdef,has_function_privilege('authenticated',p.oid,'EXECUTE') session_exec,
 has_function_privilege('anon',p.oid,'EXECUTE') anon_exec,md5(replace(prosrc,chr(13),'')) digest
from pg_proc p where p.oid in ('public.finance_close_period(uuid,timestamptz,timestamptz,jsonb,text)'::regprocedure,
'public.finance_period_preview(uuid,timestamptz,timestamptz)'::regprocedure,
'public.finance_remedial_offer(uuid,uuid,bigint,integer,text)'::regprocedure,
'finance.remedial_entitled(uuid,uuid)'::regprocedure,'finance.validate_service_order()'::regprocedure,'finance.remedial_member_added()'::regprocedure,
'public.class_session_join_url(uuid)'::regprocedure,'finance.access_allowed(uuid,uuid,uuid)'::regprocedure);
select count(*) as converted_offers from finance.offers where remedial_id is not null;
select count(*) as closed_periods from finance.period_closures;
rollback;

with tables as (
 select c.* from pg_class c join pg_namespace n on c.relnamespace=n.oid where
 (n.nspname='public' and c.relname in ('profiles','teacher_profiles','guardian_links','account_roles','account_lifecycle_audit'))
 or (n.nspname='storage' and c.relname='objects') or (n.nspname='realtime' and c.relname='messages')
 or (n.nspname='auth' and c.relname in ('users','sessions','mfa_factors','refresh_tokens'))
), routines as (
 select p.* from pg_proc p where pronamespace in ('public'::regnamespace,'auth'::regnamespace,'liveschool_internal'::regnamespace,'finance'::regnamespace)
 and proname in ('uid','immutable','has_active_role','assurance_ok','assured','active_request_account','set_teacher_mfa','teacher_mfa_policy','require_assurance','transition_account','messaging_active')
)
select
 (select json_agg(json_build_object('def',pg_get_functiondef(oid),'owner',proowner,'acl',proacl)) from routines) routines,
 (select json_agg(json_build_object('table',oid::regclass,'owner',relowner,'rls',relrowsecurity,'acl',relacl,'effective',
 (select json_agg(json_build_array(r,v,has_table_privilege(r,t.oid,v))) from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','MAINTAIN']) v))) from tables t) tables,
 (select json_agg(p) from pg_policies p where (schemaname,tablename) in (select relnamespace::regnamespace::text,relname from tables)) policies,
 (select json_agg(d) from pg_depend d where refclassid='pg_class'::regclass and refobjid in(select oid from tables)) dependencies,
 (select json_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid in(select oid from tables) and not tgisinternal) triggers,
 (select json_agg(x) from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole in (0,'authenticator'::regrole) and x like 'pgrst.db_pre_request=%') hook,
 (select count(*) from public.account_lifecycle_audit) audit_count;

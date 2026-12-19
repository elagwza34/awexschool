with tables as (
 select c.* from pg_class c join pg_namespace n on c.relnamespace=n.oid where c.relkind in ('r','p','v') and n.nspname in ('public','academic','finance','liveschool_internal','storage','realtime')
), routines as (
 select p.* from pg_proc p where pronamespace in ('public'::regnamespace,'liveschool_internal'::regnamespace,'finance'::regnamespace)
 and p.prokind='f' and p.pronamespace<>'auth'::regnamespace and not exists(select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
)
select
 (select json_agg(json_build_object('def',pg_get_functiondef(oid),'owner',proowner,'acl',proacl)) from routines) routines,
 (select json_agg(json_build_object('table',oid::regclass,'owner',relowner,'rls',relrowsecurity,'acl',relacl,'effective',
 (select json_agg(json_build_array(r,v)) filter(where has_table_privilege(r,t.oid,v)) from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','MAINTAIN']) v))) from tables t) tables,
 (select json_agg(p) from pg_policies p where (schemaname,tablename) in (select relnamespace::regnamespace::text,relname from tables)) policies,
 (select json_agg(array[d.objid,d.refobjid]) from pg_depend d where refclassid='pg_class'::regclass and refobjid in(select oid from tables)) dependencies,
 (select json_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid in(select oid from tables) and not tgisinternal) triggers,
 (select json_agg(x) from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole in (0,'authenticator'::regrole) and x like 'pgrst.db_pre_request=%') hook,
 (select json_agg(array[a.attrelid::text,a.attname::text,format_type(a.atttypid,a.atttypmod),a.attnotnull::text,a.attacl::text]) from pg_attribute a where a.attrelid in(select oid from tables) and a.attnum>0 and not a.attisdropped) columns,
 (select json_agg(pg_get_constraintdef(c.oid)) from pg_constraint c where c.conrelid in(select oid from tables)) constraints,
 (select json_agg(e) from academic.exams e) exam_context,
 (select json_agg(v) from academic.versions v) exam_versions,
 (select json_agg(r) from academic.releases r) released_results,
 (select json_agg(c) from public.class_sessions c) session_context,
 (select json_agg(c) from public.session_attendance_events c) mark_audit,
 (select json_agg(c) from public.course_assignments c) homework,
 (select json_agg(json_build_array(r,has_function_privilege(r,'public.record_session_attendance(uuid,uuid,text)','execute'))) from unnest(array['authenticated','service_role','anon']) r) writer_effective,
 (select count(*) from cron.job where jobname='liveschool-support-deadlines' or command ilike '%run_service_deadlines%') deadline_jobs,
 (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.course_assignments c) homework_hash,
 (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.session_attendance_events c) marks_hash,
 (select md5(jsonb_agg(to_jsonb(e) order by e.id)::text) from academic.exams e) exam_hash,
 (select md5(jsonb_agg(to_jsonb(v) order by v.id)::text) from academic.versions v) version_hash,
 (select count(*) from finance.orders) as orders, (select count(*) from finance.refunds) as refunds;

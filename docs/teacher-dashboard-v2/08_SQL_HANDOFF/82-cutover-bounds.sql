select (select count(*) from cron.job where jobname='liveschool-support-deadlines' or command ilike '%run_service_deadlines%') existing_job,(select count(*) from liveschool_internal.support_clock) clocks,(select count(*) from liveschool_internal.operational_requests) operations,
(select count(*) from public.class_sessions where status<>'cancelled' and ends_at>now()-interval '24 hours') upcoming,
(select count(*) from public.class_sessions where status='scheduled' and starts_at<=now() and ends_at>now()) teaching,
(select count(*) from public.class_sessions where status='scheduled' and ends_at<=now()) stale,
(select proacl from pg_proc where oid='public.record_session_attendance(uuid,uuid,text)'::regprocedure) writer_acl,
(select count(*) from public.account_roles where role_code='owner') retired;

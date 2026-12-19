select count(*) sessions,to_regclass('liveschool_internal.mark_rules') rules,to_regclass('finance.execution_confirmations') confirmations,to_regclass('liveschool_internal.session_requests') requests,
(select array_agg(attname) from pg_attribute where attrelid='public.learning_groups'::regclass and attnum>0) cols,
(select array_agg(attname) from pg_attribute where attrelid='public.class_sessions'::regclass and attnum>0) session_cols,
(select array_agg(r) from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'public.class_sessions','insert')) writers,
(select array_agg(proname) from pg_proc where prosrc ilike '%insert into public.class_sessions%') as creators,
(select md5(prosrc) from pg_proc where oid='public.teacher_work_summary()'::regprocedure) as summary from public.class_sessions;

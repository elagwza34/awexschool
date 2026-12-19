select to_regclass('finance.period_closures') as period_table,to_regclass('liveschool_internal.teacher_availability') as availability,
(select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_hours','change_teacher_hours')) as hours,
(select count(*) from finance.postings) as postings,
(select array_agg(attname) from pg_attribute where attrelid='finance.postings'::regclass and attnum>0) cols,
(select array_agg(tgname) from pg_trigger where tgrelid='finance.postings'::regclass and not tgisinternal) triggers,
(select array_agg(oid::regprocedure::text) from pg_proc where pronamespace='finance'::regnamespace and proname in ('allowed','immutable','log')) as deps,
(select count(*) from pg_proc where proname='has_active_role' and pronamespace='liveschool_internal'::regnamespace) as roles;

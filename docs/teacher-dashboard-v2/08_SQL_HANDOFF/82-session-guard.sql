select (select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.session_meetings'::regclass and conname='session_meetings_join_url_check') urls,
(select array_agg(attname) from pg_attribute where attrelid='public.session_meetings'::regclass and attnum>0) fields,
(select count(*) from public.session_meetings) meetings,(select count(*) from public.class_sessions where status='scheduled') scheduled,
(select array_agg(pg_get_constraintdef(oid)) from pg_constraint where conrelid='public.in_app_notifications'::regclass and contype='c') events;

select has_function_privilege('authenticated','public.record_session_attendance(uuid,uuid,text)','execute') writer,(select count(*) from public.session_attendance_events) events,
(select count(*) from public.teacher_earnings) legacy,
(select array_agg(attname) from pg_attribute where attrelid='public.session_attendance_events'::regclass and attnum>0) fields,
(select count(*) from public.session_attendance) marks, (select count(*) from liveschool_internal.session_requests) requests;

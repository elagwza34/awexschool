select to_regclass('public.session_roster_entries') roster,to_regclass('liveschool_internal.required_time') required_time,
(select count(*) from public.session_attendance) marks,
(select count(*) from public.session_attendance_events) events,
(select array_agg(attname) from pg_attribute where attrelid='public.session_attendance'::regclass and attnum>0) columns,
(select array_agg(attname) from pg_attribute where attrelid='public.session_roster_entries'::regclass and attnum>0) roster_columns,
(select array_agg(proname) from pg_proc where prosrc ~* 'insert into public.session_attendance\s+values') implicit_insert;

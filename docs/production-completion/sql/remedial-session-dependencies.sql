-- Read-only dependency inventory for extending class_sessions.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'session_columns', (SELECT jsonb_object_agg(column_name,
    jsonb_build_object('type', data_type, 'nullable', is_nullable))
    FROM information_schema.columns WHERE table_schema='public' AND table_name='class_sessions'),
  'session_and_attendance_constraints', (SELECT jsonb_object_agg(conname, pg_get_constraintdef(oid))
    FROM pg_constraint WHERE conrelid IN ('public.class_sessions'::regclass,
      'public.session_roster_snapshots'::regclass, 'public.session_roster_entries'::regclass,
      'public.session_attendance'::regclass)),
  'triggers', (SELECT jsonb_object_agg(tgname, pg_get_triggerdef(oid))
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.class_sessions'::regclass,
      'public.session_attendance'::regclass)),
  'session_consumers', (SELECT jsonb_agg(n.nspname || '.' || p.proname ORDER BY n.nspname,p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','liveschool_internal','finance','academic')
      AND p.prosrc LIKE '%class_sessions%')
) AS dependency_inventory;
COMMIT;

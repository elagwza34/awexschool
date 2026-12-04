-- Read-only. Run the dependency inventory alongside this query.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'group_id_required', EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.class_sessions'::regclass AND attname='group_id' AND attnotnull),
  'remedial_column_absent', NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.class_sessions'::regclass AND attname='remedial_class_id' AND NOT attisdropped),
  'legacy_sessions', (SELECT count(*) FROM public.class_sessions),
  'legacy_attendance', (SELECT count(*) FROM public.session_attendance),
  'missing_dependencies', ARRAY(SELECT signature FROM unnest(ARRAY[
     'liveschool_internal.validate_class_session()',
     'liveschool_internal.capture_session_roster_on_insert()',
     'liveschool_internal.can_access_attendance_session(uuid)',
     'liveschool_internal.can_read_attendance_row(uuid,uuid)',
     'public.record_session_attendance(uuid,uuid,text)',
     'public.manage_class_session(uuid,uuid,uuid,text,timestamptz,integer,boolean)',
     'public.class_session_join_url(uuid)']) signature WHERE to_regprocedure(signature) IS NULL),
  'roster_trigger', EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.class_sessions'::regclass AND tgname='session_roster_capture' AND tgenabled IN ('O','A'))
) AS preflight;
COMMIT;

BEGIN READ ONLY;
SELECT jsonb_build_object(
  'group_sessions', (SELECT count(*) FROM public.class_sessions WHERE group_id IS NOT NULL),
  'attendance', (SELECT count(*) FROM public.session_attendance),
  'invalid_owners', (SELECT count(*) FROM public.class_sessions WHERE num_nonnulls(group_id,remedial_class_id)<>1),
  'class_rls', (SELECT relrowsecurity FROM pg_class WHERE oid='public.class_sessions'::regclass),
  'restrictions', (SELECT jsonb_object_agg(conname,pg_get_constraintdef(oid)) FROM pg_constraint
    WHERE conrelid='public.class_sessions'::regclass AND convalidated),
  'schedule_index', (SELECT indisvalid FROM pg_index WHERE indexrelid=to_regclass('public.class_sessions_remedial_schedule')),
  'schedule_grants', (SELECT jsonb_build_object(
    'authenticated',has_function_privilege('authenticated',oid,'EXECUTE'),
    'anon',has_function_privilege('anon',oid,'EXECUTE'),
    'service_role',has_function_privilege('service_role',oid,'EXECUTE'))
    FROM pg_proc WHERE oid=to_regprocedure('public.manage_remedial_session(uuid,uuid,text,timestamptz,integer,text,text)'))
) AS postflight;
COMMIT;

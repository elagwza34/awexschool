BEGIN READ ONLY;
SELECT jsonb_build_object(
 'existing_target_relations', ARRAY(SELECT c.relname FROM pg_class c
   JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
   AND c.relname ~ '^(remedial_|session_meetings$|chat_remedial_class$)'),
 'existing_target_routines', ARRAY(SELECT n.nspname||'.'||p.proname FROM pg_proc p
   JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','liveschool_internal')
   AND p.proname ~ '^(remedial_|manage_class_session_with_meeting$|class_session_join_url$|open_remedial_thread$)'),
 'ledger_versions', ARRAY(SELECT version FROM supabase_migrations.schema_migrations
   WHERE version IN ('20261201120000','20261201121000','20261201122000')),
 'dependencies', ARRAY(SELECT signature FROM unnest(ARRAY[
   'auth.uid()', 'liveschool_internal.messaging_academic(uuid,uuid,uuid)',
   'liveschool_internal.notify_event(uuid,text,text,uuid,uuid)']) signature
   WHERE to_regprocedure(signature) IS NULL),
 'referenced_keys', (SELECT jsonb_object_agg(conrelid::regclass::text, pg_get_constraintdef(oid))
   FROM pg_constraint WHERE contype='p' AND conrelid IN (
     'public.grades'::regclass,'public.subjects'::regclass,'public.profiles'::regclass,
     'public.teacher_profiles'::regclass,'public.class_sessions'::regclass)),
 'notify_default_count', (SELECT pronargdefaults FROM pg_proc WHERE oid=to_regprocedure('liveschool_internal.notify_event(uuid,text,text,uuid,uuid)')), 'existing_chat_row_estimate', (SELECT reltuples::bigint FROM pg_class WHERE oid='public.chat_threads'::regclass)
) AS rollout_state;
COMMIT;

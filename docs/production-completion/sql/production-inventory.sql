-- Read-only production inventory. No application rows or secret values.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'tables', (SELECT jsonb_object_agg(n.nspname || '.' || c.relname,
    jsonb_build_object('rls', c.relrowsecurity, 'policies',
      (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)))
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public', 'liveschool_internal') AND c.relkind IN ('r','p')),
  'chat_columns', (SELECT jsonb_agg(column_name ORDER BY ordinal_position)
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'chat_threads'),
  'chat_constraints', (SELECT jsonb_object_agg(conname, pg_get_constraintdef(oid))
    FROM pg_constraint WHERE conrelid = to_regclass('public.chat_threads')),
  'functions', (SELECT jsonb_object_agg(
    n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    jsonb_build_object('security_definer', p.prosecdef,
      'anon', has_function_privilege('anon',p.oid,'EXECUTE'),
      'authenticated', has_function_privilege('authenticated',p.oid,'EXECUTE'),
      'service_role', has_function_privilege('service_role',p.oid,'EXECUTE')))
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'liveschool_internal')
      AND p.proname ~ '(teacher_applic|remedial|class_session|messaging|send_message|attendance|course)'),
  'buckets', (SELECT jsonb_object_agg(id, jsonb_build_object('public', public,
    'file_size_limit', file_size_limit, 'allowed_mime_types', allowed_mime_types)) FROM storage.buckets),
  'storage_policies', (SELECT jsonb_agg(policyname ORDER BY policyname)
    FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'),
  'realtime', (SELECT jsonb_agg(schemaname || '.' || tablename ORDER BY schemaname, tablename)
    FROM pg_publication_tables WHERE pubname = 'supabase_realtime'),
  'broadcast_policies', (SELECT jsonb_agg(policyname ORDER BY policyname)
    FROM pg_policies WHERE schemaname = 'realtime' AND tablename = 'messages'),
  'finance_group_chat_gate', coalesce(strpos(pg_get_functiondef(
    to_regprocedure('liveschool_internal.messaging_member(uuid,uuid)')),
    'finance.access_allowed') > 0, false),
  'ledger', (SELECT coalesce(jsonb_agg(version ORDER BY version), '[]'::jsonb)
    FROM supabase_migrations.schema_migrations
    WHERE version BETWEEN '20261201' AND '20261205')
) AS production_inventory;
COMMIT;


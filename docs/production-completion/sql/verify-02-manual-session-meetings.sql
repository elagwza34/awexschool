-- Read-only production verification. A missing row or false required flag blocks advancement.
BEGIN READ ONLY;
SELECT jsonb_build_object(
 'relations', (SELECT jsonb_object_agg(c.relname,jsonb_build_object(
   'rls',c.relrowsecurity,'policies',(SELECT jsonb_agg(polname ORDER BY polname) FROM pg_policy WHERE polrelid=c.oid),
   'authenticated_select',has_table_privilege('authenticated',c.oid,'SELECT'),
   'anon_access',has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE'),
   'authenticated_write',has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE'),
   'indexes',(SELECT jsonb_agg(pg_get_indexdef(i.indexrelid) ORDER BY i.indexrelid) FROM pg_index i WHERE i.indrelid=c.oid AND i.indisvalid),
   'constraints',(SELECT jsonb_object_agg(k.conname,pg_get_constraintdef(k.oid)) FROM pg_constraint k WHERE k.conrelid=c.oid AND k.convalidated)))
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname IN ('session_meetings')),
 'routines', (SELECT jsonb_object_agg(signature, CASE WHEN f.oid IS NOT NULL THEN jsonb_build_object(
   'security_definer',f.prosecdef,'settings',f.proconfig,
   'anon',has_function_privilege('anon',f.oid,'EXECUTE'),
   'authenticated',has_function_privilege('authenticated',f.oid,'EXECUTE'),
   'service_role',has_function_privilege('service_role',f.oid,'EXECUTE')) END)
   FROM unnest(ARRAY['public.manage_class_session_with_meeting(uuid,uuid,uuid,text,timestamptz,integer,boolean,text)',
     'public.class_session_join_url(uuid)']) signature
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(signature))
) AS verification;
COMMIT;

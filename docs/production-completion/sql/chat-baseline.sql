-- Compare these normalized body hashes with the checked-in baseline before replacing functions.
BEGIN READ ONLY;
SELECT n.nspname || '.' || p.proname AS routine,
       md5(regexp_replace(p.prosrc, '[[:space:]]+', '', 'g')) AS body_hash,
       p.prosecdef AS security_definer, p.proconfig AS routine_settings
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.oid IN (
  to_regprocedure('liveschool_internal.messaging_member(uuid,uuid)'),
  to_regprocedure('public.messaging_thread_list()'),
  to_regprocedure('public.send_message(uuid,uuid,text)')
)
ORDER BY routine;
COMMIT;

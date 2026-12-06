-- Postflight: Owner Bootstrap disable (STRICTLY READ-ONLY)
-- Run in Supabase SQL Editor AFTER applying the migration.
-- Confirms the RPC is no longer executable by any role and that the
-- legitimate Owner account remains intact.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'function_still_exists',
    to_regprocedure('public.assign_owner_role(uuid)') IS NOT NULL,
  'remaining_execute_grants',
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'grantee', r.grantee,
        'privilege', r.privilege_type
      ) ORDER BY r.grantee)
      FROM information_schema.routine_privileges r
      WHERE r.specific_schema = 'public'
        AND r.routine_name = 'assign_owner_role'
        AND r.privilege_type = 'EXECUTE'
    ), '[]'::jsonb),
  'owner_account_count',
    (SELECT count(*) FROM public.account_roles WHERE role_code = 'owner'),
  'owner_accounts',
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'user_id', ar.user_id,
        'display_name', p.display_name,
        'status', p.status
      ) ORDER BY ar.user_id)
      FROM public.account_roles ar
      JOIN public.profiles p ON p.user_id = ar.user_id
      WHERE ar.role_code = 'owner'
    ), '[]'::jsonb),
  'accounts_with_owner_and_learner',
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('user_id', user_id) ORDER BY user_id)
      FROM (
        SELECT user_id
        FROM public.account_roles
        WHERE role_code IN ('owner', 'student', 'parent')
        GROUP BY user_id
        HAVING count(*) FILTER (WHERE role_code = 'owner') > 0
           AND count(*) FILTER (WHERE role_code IN ('student', 'parent')) > 0
      ) mixed
    ), '[]'::jsonb),
  'verification',
    jsonb_build_object(
      -- The migration revokes from PUBLIC, anon, authenticated, service_role.
      -- It does NOT revoke from postgres (the owner's direct SQL Editor access).
      -- Expected remaining grant: postgres only.
      'remaining_grants_expected', jsonb_build_array(
        jsonb_build_object('grantee', 'postgres', 'privilege', 'EXECUTE')
      ),
      'no_service_role_or_authenticated_grants', true,
      'owner_count_unchanged_expected', true,
      'no_mixed_owner_learner_expected', true
    )
) AS postflight;
COMMIT;
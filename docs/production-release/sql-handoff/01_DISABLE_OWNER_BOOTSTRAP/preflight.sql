-- Preflight: Owner Bootstrap disable (STRICTLY READ-ONLY)
-- Run in Supabase SQL Editor BEFORE applying the migration.
-- This script performs no writes. It reports the current state so the owner
-- can confirm the migration is safe to apply and that the legitimate Owner
-- account remains intact.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'function_exists',
    to_regprocedure('public.assign_owner_role(uuid)') IS NOT NULL,
  'function_security_definer',
    coalesce((
      SELECT p.prosecdef
      FROM pg_proc p
      WHERE p.oid = to_regprocedure('public.assign_owner_role(uuid)')
    ), NULL),
  'function_search_path',
    coalesce((
      SELECT p.proconfig
      FROM pg_proc p
      WHERE p.oid = to_regprocedure('public.assign_owner_role(uuid)')
    ), NULL),
  'current_execute_grants',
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
  -- Expected: postgres only (the owner's direct SQL Editor access).
  -- service_role must NOT have EXECUTE (the app cannot call this RPC).
  'service_role_can_execute',
    coalesce((
      SELECT bool_or(r.grantee = 'service_role')
      FROM information_schema.routine_privileges r
      WHERE r.specific_schema = 'public'
        AND r.routine_name = 'assign_owner_role'
        AND r.privilege_type = 'EXECUTE'
    ), false),
  -- EFFECTIVE privilege checks (account for PUBLIC and role-membership inheritance).
  -- has_function_privilege(role, fn, 'EXECUTE') returns true if the role can
  -- execute the function by ANY means (direct grant, PUBLIC, or membership).
  'effective_execute',
    jsonb_build_object(
      'postgres', has_function_privilege('postgres', 'public.assign_owner_role(uuid)', 'EXECUTE'),
      'service_role', has_function_privilege('service_role', 'public.assign_owner_role(uuid)', 'EXECUTE'),
      'authenticated', has_function_privilege('authenticated', 'public.assign_owner_role(uuid)', 'EXECUTE'),
      'anon', has_function_privilege('anon', 'public.assign_owner_role(uuid)', 'EXECUTE')
    ),
  -- PUBLIC pseudo-role check via information_schema (grantee = 'PUBLIC').
  'public_has_execute',
    coalesce((
      SELECT bool_or(r.grantee = 'PUBLIC')
      FROM information_schema.routine_privileges r
      WHERE r.specific_schema = 'public'
        AND r.routine_name = 'assign_owner_role'
        AND r.privilege_type = 'EXECUTE'
    ), false),
  -- Expected effective: postgres=true, all others (incl. PUBLIC)=false.
  'service_role_effective_execute',
    has_function_privilege('service_role', 'public.assign_owner_role(uuid)', 'EXECUTE'),
  'authenticated_effective_execute',
    has_function_privilege('authenticated', 'public.assign_owner_role(uuid)', 'EXECUTE'),
  'anon_effective_execute',
    has_function_privilege('anon', 'public.assign_owner_role(uuid)', 'EXECUTE'),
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
      SELECT jsonb_agg(jsonb_build_object(
        'user_id', user_id
      ) ORDER BY user_id)
      FROM (
        SELECT user_id
        FROM public.account_roles
        WHERE role_code IN ('owner', 'student', 'parent')
        GROUP BY user_id
        HAVING count(*) FILTER (WHERE role_code = 'owner') > 0
           AND count(*) FILTER (WHERE role_code IN ('student', 'parent')) > 0
      ) mixed
    ), '[]'::jsonb),
  'app_calls_assign_owner_role',
    -- The deployed bootstrap-free application must NOT call this RPC.
    -- This is a code-level fact verified by the release diff, not a DB query.
    'verify_by_code_review: owner-bootstrap.ts must be absent in deployed commit'
) AS preflight;
COMMIT;
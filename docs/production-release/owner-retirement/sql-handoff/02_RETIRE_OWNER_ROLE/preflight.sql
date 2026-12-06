-- Preflight: Retire Owner role (STRICTLY READ-ONLY)
-- Run BEFORE the retirement migration.
-- Confirms: no active owner accounts remain (conversion done), admin exists, owner-specific objects present.
-- This script performs no writes.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'active_owner_count',
    (SELECT count(*) FROM public.account_roles ar
     JOIN public.profiles p ON p.user_id = ar.user_id
     WHERE ar.role_code = 'owner' AND p.status = 'active'),
  'owner_assignments',
    coalesce((SELECT jsonb_agg(jsonb_build_object('user_id', ar.user_id, 'status', p.status) ORDER BY ar.user_id)
              FROM public.account_roles ar JOIN public.profiles p ON p.user_id = ar.user_id
              WHERE ar.role_code = 'owner'), '[]'::jsonb),
  'admin_count',
    (SELECT count(*) FROM public.account_roles WHERE role_code = 'admin'),
  'active_admin_count',
    (SELECT count(*) FROM public.account_roles ar JOIN public.profiles p ON p.user_id = ar.user_id
     WHERE ar.role_code = 'admin' AND p.status = 'active'),
  'owner_role_in_catalog',
    EXISTS (SELECT 1 FROM public.roles WHERE role_code = 'owner'),
  'owner_functions',
    jsonb_build_object(
      'assign_owner_role', to_regprocedure('public.assign_owner_role(uuid)') IS NOT NULL,
      'owner_change_managed_account', to_regprocedure('public.owner_change_managed_account(uuid,text,text,text)') IS NOT NULL,
      'owner_service_assignment_queue', to_regprocedure('public.owner_service_assignment_queue()') IS NOT NULL
    ),
  'owner_account_activity_rows',
    (SELECT count(*) FROM public.owner_account_activity),
  'verification',
    jsonb_build_object(
      'expected_active_owner_count', 0,
      'expected_active_admin_count_at_least', 1,
      'note', 'Do NOT proceed if active_owner_count > 0 (convert first) or active_admin_count = 0 (no admin). owner_account_activity is preserved as audit.'
    )
) AS retirement_preflight;
COMMIT;
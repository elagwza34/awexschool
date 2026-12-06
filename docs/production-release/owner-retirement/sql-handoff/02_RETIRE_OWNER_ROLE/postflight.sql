-- Postflight: Retire Owner role (STRICTLY READ-ONLY)
-- Run AFTER the retirement migration.
-- Confirms: no owner assignments, owner role gone from catalog, owner functions dropped, admin intact, audit preserved.
BEGIN READ ONLY;
SELECT jsonb_build_object(
  'owner_assignment_count',
    (SELECT count(*) FROM public.account_roles WHERE role_code = 'owner'),
  'owner_role_in_catalog',
    EXISTS (SELECT 1 FROM public.roles WHERE role_code = 'owner'),
  'owner_functions_remaining',
    jsonb_build_object(
      'assign_owner_role', to_regprocedure('public.assign_owner_role(uuid)') IS NOT NULL,
      'owner_change_managed_account', to_regprocedure('public.owner_change_managed_account(uuid,text,text,text)') IS NOT NULL,
      'owner_service_assignment_queue', to_regprocedure('public.owner_service_assignment_queue()') IS NOT NULL
    ),
  'active_admin_count',
    (SELECT count(*) FROM public.account_roles ar JOIN public.profiles p ON p.user_id = ar.user_id
     WHERE ar.role_code = 'admin' AND p.status = 'active'),
  'owner_account_activity_preserved',
    (SELECT count(*) FROM public.owner_account_activity),
  'verification',
    jsonb_build_object(
      'expected_owner_assignment_count', 0,
      'expected_owner_role_in_catalog', false,
      'expected_owner_functions_remaining_all_false', true,
      'expected_active_admin_count_at_least', 1,
      'expected_audit_preserved', true
    )
) AS retirement_postflight;
COMMIT;
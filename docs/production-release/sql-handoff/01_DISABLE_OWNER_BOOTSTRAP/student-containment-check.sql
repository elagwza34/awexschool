-- Individual test-student containment check (STRICTLY READ-ONLY)
-- Run in Supabase SQL Editor AFTER the migration.
-- Purpose: confirm the previously affected test student is Student only
-- (no owner, no privileged roles).
--
-- Fill in the target account identifier below. Use EITHER the auth user_id
-- (UUID) OR the email. Set the unused one to NULL.
--
-- This script performs no writes.
BEGIN READ ONLY;
WITH target AS (
  SELECT
    NULLIF('REPLACE_WITH_TEST_STUDENT_USER_ID', 'REPLACE_WITH_TEST_STUDENT_USER_ID')::uuid AS user_id,
    NULLIF(lower('REPLACE_WITH_TEST_STUDENT_EMAIL'), 'REPLACE_WITH_TEST_STUDENT_EMAIL') AS email
)
SELECT jsonb_build_object(
  'resolved_user_id',
    (SELECT coalesce(t.user_id, u.id)
     FROM target t
     LEFT JOIN auth.users u ON (t.email IS NOT NULL AND lower(u.email) = t.email)
     LIMIT 1),
  'found',
    (SELECT (t.user_id IS NOT NULL OR EXISTS (
        SELECT 1 FROM auth.users u, target t
        WHERE t.email IS NOT NULL AND lower(u.email) = t.email))
     FROM target t),
  'roles',
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'role_code', ar.role_code
      ) ORDER BY ar.role_code)
      FROM public.account_roles ar
      JOIN target t ON (ar.user_id = t.user_id
        OR (t.email IS NOT NULL AND ar.user_id = (SELECT id FROM auth.users u WHERE lower(u.email) = t.email LIMIT 1)))
    ), '[]'::jsonb),
  'profile_status',
    coalesce((
      SELECT p.status
      FROM public.profiles p
      JOIN target t ON (p.user_id = t.user_id
        OR (t.email IS NOT NULL AND p.user_id = (SELECT id FROM auth.users u WHERE lower(u.email) = t.email LIMIT 1)))
      LIMIT 1
    ), NULL),
  'has_owner_role',
    EXISTS (
      SELECT 1 FROM public.account_roles ar
      JOIN target t ON (ar.user_id = t.user_id
        OR (t.email IS NOT NULL AND ar.user_id = (SELECT id FROM auth.users u WHERE lower(u.email) = t.email LIMIT 1)))
      WHERE ar.role_code = 'owner'
    ),
  'has_privileged_role',
    EXISTS (
      SELECT 1 FROM public.account_roles ar
      JOIN target t ON (ar.user_id = t.user_id
        OR (t.email IS NOT NULL AND ar.user_id = (SELECT id FROM auth.users u WHERE lower(u.email) = t.email LIMIT 1)))
      WHERE ar.role_code IN ('owner', 'admin', 'manager', 'support')
    ),
  'verification',
    jsonb_build_object(
      'expected_roles', jsonb_build_array(jsonb_build_object('role_code', 'student')),
      'expected_has_owner_role', false,
      'expected_has_privileged_role', false,
      'expected_profile_status', 'active'
    )
) AS student_containment;
COMMIT;
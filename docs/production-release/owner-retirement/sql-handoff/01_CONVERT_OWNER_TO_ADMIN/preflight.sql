-- Preflight: Convert legitimate Owner -> Admin (STRICTLY READ-ONLY)
-- Run in Supabase SQL Editor BEFORE the conversion migration.
-- Replace the target user_id with the approved legitimate Owner account.
-- This script performs no writes.
BEGIN READ ONLY;
WITH target AS (
  SELECT NULLIF('9430cf19-4c39-454f-a96e-6184de3c4c21', 'REPLACE_WITH_APPROVED_OWNER_USER_ID')::uuid AS user_id
)
SELECT jsonb_build_object(
  'target_user_id', (SELECT user_id FROM target),
  'found', (SELECT user_id IS NOT NULL FROM target),
  'profile',
    (SELECT jsonb_build_object('display_name', p.display_name, 'status', p.status)
     FROM public.profiles p, target t WHERE p.user_id = t.user_id LIMIT 1),
  'current_roles',
    coalesce((SELECT jsonb_agg(jsonb_build_object('role_code', ar.role_code) ORDER BY ar.role_code)
              FROM public.account_roles ar, target t WHERE ar.user_id = t.user_id), '[]'::jsonb),
  'is_active_owner',
    EXISTS (SELECT 1 FROM public.account_roles ar, target t
            WHERE ar.user_id = t.user_id AND ar.role_code = 'owner'
              AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = t.user_id AND p.status = 'active')),
  'already_admin',
    EXISTS (SELECT 1 FROM public.account_roles ar, target t
            WHERE ar.user_id = t.user_id AND ar.role_code = 'admin'),
  'auth_identity',
    (SELECT jsonb_build_object('id', u.id, 'email', u.email, 'email_confirmed_at', u.email_confirmed_at)
     FROM auth.users u, target t WHERE u.id = t.user_id LIMIT 1),
  'verification',
    jsonb_build_object(
      'expected_is_active_owner', true,
      'expected_already_admin', false,
      'expected_profile_status', 'active',
      'note', 'Do NOT proceed if is_active_owner=false or already_admin=true. Confirm target is the approved legitimate Owner.'
    )
) AS conversion_preflight;
COMMIT;
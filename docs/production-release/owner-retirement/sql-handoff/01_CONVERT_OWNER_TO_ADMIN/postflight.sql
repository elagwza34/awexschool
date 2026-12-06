-- Postflight: Convert legitimate Owner -> Admin (STRICTLY READ-ONLY)
-- Run in Supabase SQL Editor AFTER the conversion migration.
-- Confirms target is admin (not owner), profile intact, identity preserved.
BEGIN READ ONLY;
WITH target AS (
  SELECT NULLIF('9430cf19-4c39-454f-a96e-6184de3c4c21', 'REPLACE_WITH_APPROVED_OWNER_USER_ID')::uuid AS user_id
)
SELECT jsonb_build_object(
  'target_user_id', (SELECT user_id FROM target),
  'roles',
    coalesce((SELECT jsonb_agg(jsonb_build_object('role_code', ar.role_code) ORDER BY ar.role_code)
              FROM public.account_roles ar, target t WHERE ar.user_id = t.user_id), '[]'::jsonb),
  'profile',
    (SELECT jsonb_build_object('display_name', p.display_name, 'status', p.status)
     FROM public.profiles p, target t WHERE p.user_id = t.user_id LIMIT 1),
  'has_admin',
    EXISTS (SELECT 1 FROM public.account_roles ar, target t WHERE ar.user_id = t.user_id AND ar.role_code = 'admin'),
  'has_owner',
    EXISTS (SELECT 1 FROM public.account_roles ar, target t WHERE ar.user_id = t.user_id AND ar.role_code = 'owner'),
  'auth_identity',
    (SELECT jsonb_build_object('id', u.id, 'email', u.email, 'email_confirmed_at', u.email_confirmed_at)
     FROM auth.users u, target t WHERE u.id = t.user_id LIMIT 1),
  'audit_trail',
    coalesce((SELECT jsonb_agg(jsonb_build_object('kind', a.kind, 'before', a.before_value, 'after', a.after_value) ORDER BY a.created_at)
              FROM public.owner_account_activity a, target t WHERE a.account_id = t.user_id), '[]'::jsonb),
  'verification',
    jsonb_build_object(
      'expected_has_admin', true,
      'expected_has_owner', false,
      'expected_profile_status', 'active'
    )
) AS conversion_postflight;
COMMIT;
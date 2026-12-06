-- Migration: Convert legitimate Owner -> Admin (copy-ready for Supabase SQL Editor)
-- Preserves auth.users identity and public.profiles. Only changes account_roles.
-- Replace the target user_id with the approved legitimate Owner account.
-- Requires explicit owner approval for THIS specific account.
BEGIN;

-- Precondition: target must exist, be an active owner, and not already admin.
DO $precondition$
DECLARE
  v_uid uuid := '9430cf19-4c39-454f-a96e-6184de3c4c21'::uuid;
  v_is_owner boolean;
  v_is_admin boolean;
  v_active boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.account_roles WHERE user_id = v_uid AND role_code = 'owner') INTO v_is_owner;
  SELECT EXISTS (SELECT 1 FROM public.account_roles WHERE user_id = v_uid AND role_code = 'admin') INTO v_is_admin;
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid AND status = 'active') INTO v_active;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'target is not an owner — aborting conversion';
  END IF;
  IF v_is_admin THEN
    RAISE EXCEPTION 'target already has admin — aborting conversion';
  END IF;
  IF NOT v_active THEN
    RAISE EXCEPTION 'target is not active — aborting conversion';
  END IF;
END $precondition$;

-- Convert: add admin, remove owner. Identity/profile untouched.
INSERT INTO public.account_roles (user_id, role_code)
VALUES ('9430cf19-4c39-454f-a96e-6184de3c4c21'::uuid, 'admin')
ON CONFLICT (user_id, role_code) DO NOTHING;

DELETE FROM public.account_roles
WHERE user_id = '9430cf19-4c39-454f-a96e-6184de3c4c21'::uuid AND role_code = 'owner';

-- Audit trail (preserve). owner_account_activity.kind is constrained to ('status','staff_role').
INSERT INTO public.owner_account_activity (actor_id, account_id, kind, before_value, after_value)
VALUES ('9430cf19-4c39-454f-a96e-6184de3c4c21'::uuid,
        '9430cf19-4c39-454f-a96e-6184de3c4c21'::uuid,
        'staff_role', 'owner', 'admin');

COMMIT;
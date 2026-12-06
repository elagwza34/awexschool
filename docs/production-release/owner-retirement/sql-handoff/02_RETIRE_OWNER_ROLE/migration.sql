-- Migration: Retire Owner role (copy-ready for Supabase SQL Editor)
-- CONTRACT phase. Requires: conversion done (no active owner), admin exists.
-- Removes owner from role arrays, retires owner-specific functions, removes owner assignments,
-- removes owner from role catalog. Preserves owner_account_activity audit table + rows.
-- Historical applied migrations are NOT modified.
BEGIN;

-- Precondition: no active owner remains; at least one active admin exists.
DO $precondition$
DECLARE
  v_active_owner int;
  v_active_admin int;
BEGIN
  SELECT count(*) INTO v_active_owner
  FROM public.account_roles ar JOIN public.profiles p ON p.user_id = ar.user_id
  WHERE ar.role_code = 'owner' AND p.status = 'active';
  IF v_active_owner > 0 THEN
    RAISE EXCEPTION 'active owner accounts remain — convert them first, aborting';
  END IF;
  SELECT count(*) INTO v_active_admin
  FROM public.account_roles ar JOIN public.profiles p ON p.user_id = ar.user_id
  WHERE ar.role_code = 'admin' AND p.status = 'active';
  IF v_active_admin = 0 THEN
    RAISE EXCEPTION 'no active admin — cannot retire owner, aborting';
  END IF;
END $precondition$;

-- 1. Remove owner assignments from remaining (disabled QA) accounts. Do NOT activate them.
DELETE FROM public.account_roles WHERE role_code = 'owner';

-- 2. Retire owner-specific functions (revoke + drop).
REVOKE ALL ON FUNCTION public.assign_owner_role(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.owner_change_managed_account(uuid,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.owner_service_assignment_queue() FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION IF EXISTS public.assign_owner_role(uuid);
DROP FUNCTION IF EXISTS public.owner_change_managed_account(uuid,text,text,text);
DROP FUNCTION IF EXISTS public.owner_service_assignment_queue();

-- 3. Remove owner from role catalog (only safe now that no account_roles reference it).
DELETE FROM public.roles WHERE role_code = 'owner';

-- NOTE: owner_account_activity table + rows are PRESERVED as historical audit [H].
-- NOTE: role-array owner references in OTHER functions are handled by the expand migration
--       (Stage A) that accompanies the compatibility code deployment. This contract migration
--       assumes the expand migration already replaced array['owner',...] with array['admin',...].

COMMIT;
-- Migration: Disable Owner Bootstrap RPC (copy-ready for Supabase SQL Editor)
-- Equivalent to supabase/migrations/20261205130000_disable_owner_bootstrap_rpc.sql
-- with an added safety precondition that aborts on an unexpected state.
--
-- APPLY ONLY AFTER the bootstrap-free application is deployed and verified.
-- The currently deployed application (a25844f) still contains owner-bootstrap.ts
-- which calls assign_owner_role. Applying this migration before deploying the
-- bootstrap-free code will cause owner auto-bootstrap to fail (returns "failed").
-- The legitimate Owner account already exists and is not affected by this revoke.
BEGIN;

-- Precondition: the function must exist. Abort if the production state is unexpected.
DO $precondition$
BEGIN
  IF to_regprocedure('public.assign_owner_role(uuid)') IS NULL THEN
    RAISE EXCEPTION 'assign_owner_role(uuid) not found — production state unexpected, aborting';
  END IF;
END $precondition$;

REVOKE ALL ON FUNCTION public.assign_owner_role(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
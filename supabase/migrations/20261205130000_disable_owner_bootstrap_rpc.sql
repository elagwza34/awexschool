-- Phase 1 only. Apply after the bootstrap-free application is deployed.
BEGIN;
REVOKE ALL ON FUNCTION public.assign_owner_role(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
COMMIT;

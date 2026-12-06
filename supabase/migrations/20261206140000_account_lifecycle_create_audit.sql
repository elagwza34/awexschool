-- Extend lifecycle audit to record account creation.
-- Owner executes manually via Supabase SQL Editor. Historical migrations unchanged.
BEGIN;

alter table public.account_lifecycle_audit
  drop constraint if exists account_lifecycle_audit_action_check;

alter table public.account_lifecycle_audit
  add constraint account_lifecycle_audit_action_check
  check (action in ('create', 'deactivate', 'reactivate', 'delete'));

COMMIT;
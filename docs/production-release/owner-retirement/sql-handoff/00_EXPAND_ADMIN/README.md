# Expand Migration (Stage A) — Add Admin to Owner-Only Checks

**Purpose:** Make Admin == Owner capability while keeping Owner functional. Applied BEFORE conversion and owner-free code.

**Method:** `CREATE OR REPLACE FUNCTION` for each owner-only function, adding `'admin'` to the role array (keeping `'owner'`). Historical migrations untouched. Owner executes manually.

## Functions to expand (owner-only → admin+owner)

| Function (migration source) | Change |
|---|---|
| `finance.finance_delegate`, `finance.finance_enable_course`, `finance.finance_method` (`20261128170000_finance_core.sql`) | `messaging_active(auth.uid(),array['owner'])` → `array['owner','admin']` |
| `public.owner_change_managed_account`, `public.owner_service_assignment_queue` (`20261127130000_owner_administration.sql`) | `has_active_role(...,array['owner'])` → `array['admin','owner']` |
| Messaging admin queue / assign functions (`20261128150000_messaging.sql`) | `messaging_active(...,array['owner'])` → `array['owner','admin']` |
| Exam owner flags (`20261128160000_exam_core.sql`) | `messaging_active(...,array['owner'])` → `array['owner','admin']` |
| Reporting activity (`20261128180000_reporting_activity.sql`) | `has_active_role(...,array['owner'])` → `array['owner','admin']`; `array['owner','admin','manager']` unchanged |
| Remedial classes (`20261201120000_remedial_classes.sql`) | `messaging_active(...,array['owner'])` → `array['owner','admin']` |
| Finance reads/accounting (`20261128170400`, `20261128170600`) | owner-only → `array['owner','admin']` |
| Customer service scope (`20261127120000`) | `has_active_role(...,array['owner'])` → `array['owner','admin']` |

## Generation rule
For each function, copy the exact current production body (from the applied migration), change ONLY the owner-only role array to include `'admin'`, and `CREATE OR REPLACE`. Do NOT change any other logic. The owner generates the exact `CREATE OR REPLACE` statements from the production function definitions (read-only `pg_get_functiondef`).

## Expected result
- Admin can execute every owner-only RPC.
- Owner still works.
- No non-admin role gains access.

## Rollback
Re-run the original function bodies (owner-only) from the migration source. Owner-approved.

## GO/NO-GO
GO only if postflight confirms admin can execute all listed RPCs and owner still works.
# Database Migration Sequence (Phase 5) — Expand-and-Contract

**Rule:** Owner executes ALL production SQL manually via Supabase SQL Editor. Never modify migration history. Historical applied migrations stay byte-for-byte.

## Strategy: expand → migrate → contract

### Stage A — EXPAND (add Admin, keep Owner)
Goal: Admin can do everything Owner can, while Owner still works.
1. Replace owner-inclusive checks with admin-inclusive checks that ALSO keep owner:
   - `array['owner','admin']` → `array['admin','owner']` (no-op reorder, safe).
   - `array['owner']` → `array['admin','owner']` (add admin, keep owner).
   - Owner-only RPCs (`finance_delegate`, `finance_method`, `finance_enable_course`, `owner_change_managed_account`, `owner_service_assignment_queue`) → allow `array['admin','owner']`.
2. Add Last-Admin protection functions (Phase 3).
3. Add `admin` to any owner-only RLS policy (keep owner).
**Result:** Admin == Owner capability; Owner still functional.

### Stage B — MIGRATE (convert account)
4. Convert "Mahmoud" (`9430cf19`) Owner→Admin (guarded, Phase 4).
5. Verify Admin login + all critical operations.
**Result:** Active privileged account is now Admin.

### Stage C — CONTRACT (remove Owner)
6. Remove `owner` from all role arrays: `array['admin','owner']` → `array['admin']`; `array['admin','owner',...]` → `array['admin',...]`.
7. Retire owner-specific functions: `assign_owner_role`, `owner_change_managed_account`, `owner_service_assignment_queue` (revoke/drop).
8. Remove owner role assignments from the 6 disabled QA accounts (do NOT activate).
9. Remove `('owner','المالك')` from `public.roles` catalog (only after no account_roles reference it).
10. Keep `owner_account_activity` table + rows as audit [H].
**Result:** No active Owner role; Admin is highest.

## Ordering constraints
- Stage A MUST deploy before Stage B/C (code compatibility).
- The current legitimate Owner MUST remain functional until a verified Admin is operational (Stage B).
- Do NOT drop `owner_account_activity` (audit).
- Do NOT activate disabled QA accounts.
- `class_sessions_one_owner` constraint is NOT a role dependency (rename only, optional).

## Migration file plan (owner-executed, in order)
| # | File (handoff) | Stage |
|---|---|---|
| 1 | `01_CONVERT_OWNER_TO_ADMIN/preflight.sql` | A/B |
| 2 | `01_CONVERT_OWNER_TO_ADMIN/migration.sql` | B |
| 3 | `01_CONVERT_OWNER_TO_ADMIN/postflight.sql` | B |
| 4 | `02_RETIRE_OWNER_ROLE/preflight.sql` | C |
| 5 | `02_RETIRE_OWNER_ROLE/migration.sql` | C |
| 6 | `02_RETIRE_OWNER_ROLE/postflight.sql` | C |

**Note:** The expand-stage role-array changes (Stage A) are bundled into the compatibility code deployment + a single expand migration. The handoff files here focus on the account conversion (Stage B) and owner retirement (Stage C). The expand migration is provided as `02_RETIRE_OWNER_ROLE/migration.sql` with expand+contract in one reviewed transaction set, gated by preflight.
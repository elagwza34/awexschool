# Final Production Transition Runbook — Owner → Admin

**Order verified on isolated PostgreSQL** (`tests/database/owner-transition.sql` PASS). Last-admin protection runs BEFORE conversion; conversion (add admin, remove owner) does not violate protection triggers.

**Rule:** Owner executes ALL production SQL manually via Supabase SQL Editor. Agent never executes production SQL. No push/deploy without explicit approval.

---

## Step 1 — Preflight
- **Who:** Owner
- **File:** `docs/production-release/owner-retirement/sql-handoff/01_CONVERT_OWNER_TO_ADMIN/preflight.sql`
- **Expected:** target `9430cf19` is active owner, not already admin, profile active.
- **GO/NO-GO:** GO if `is_active_owner=true`, `already_admin=false`. NO-GO otherwise.

## Step 2 — Compatibility deployment gate
- **Who:** Owner (after approval)
- **Branch:** `main` (`5a7ccda`) — admin+owner compatible.
- **Expected:** Hostinger SHA = `5a7ccda`; admin and owner both work.
- **GO/NO-GO:** GO if deployed SHA matches and both roles authenticate. NO-GO otherwise.

## Step 3 — Expand SQL (admin == owner)
- **Who:** Owner
- **File:** `docs/production-release/owner-retirement/sql-handoff/00_EXPAND_ADMIN/` (generate `CREATE OR REPLACE` from production bodies per README).
- **Expected:** admin can execute all owner-only RPCs; owner still works.
- **GO/NO-GO:** GO if postflight confirms. NO-GO if any RPC denies admin.

## Step 4 — Last-Admin protection
- **Who:** Owner
- **File:** `supabase/migrations/20261206120000_admin_last_admin_protection.sql`
- **Expected:** triggers installed; demote/suspend last admin blocked (23514).
- **GO/NO-GO:** GO if triggers present. NO-GO if absent.

## Step 5 — Admin conversion
- **Who:** Owner
- **Files:** `01_CONVERT_OWNER_TO_ADMIN/migration.sql` (preflight already done in Step 1).
- **Expected:** `9430cf19` has admin (not owner), active, profile intact; student/parent unchanged.
- **GO/NO-GO:** GO if postflight `has_admin=true`, `has_owner=false`. NO-GO otherwise.

## Step 6 — Admin authentication verification
- **Who:** Owner
- **Check:** log in as `9430cf19`; access `/admin`, `/admin/settings`, `/admin/permissions`, `/admin/integrations`, finance, chat, remedial.
- **Expected:** full admin access; last-admin protection active.
- **GO/NO-GO:** GO if all critical operations succeed. NO-GO on any denial/lockout.

## Step 7 — Owner-free deployment
- **Who:** Owner (after approval)
- **Branch:** `owner-free-phase4` (`a797ece`).
- **Expected:** Hostinger SHA = `a797ece`; admin works; no owner runtime dependency.
- **GO/NO-GO:** GO if deployed and admin works. NO-GO otherwise.

## Step 8 — Owner retirement SQL (contract)
- **Who:** Owner
- **Files:** `02_RETIRE_OWNER_ROLE/preflight.sql` → `migration.sql` → `postflight.sql`.
- **Expected:** 0 owner assignments, owner role gone from catalog, owner functions dropped, admin intact, `owner_account_activity` preserved; future owner assignment rejected (FK).
- **GO/NO-GO:** GO if postflight all expected. NO-GO if active owner remains or admin lost.

## Step 9 — Postflight and security verification
- **Who:** Owner
- **Checks:** `02_RETIRE_OWNER_ROLE/postflight.sql`; `student-containment-check.sql` (Student-only); grep confirms no runtime owner refs; RLS/RPC independent of owner.
- **Expected:** no active owner, admin highest, student restricted, audit preserved.
- **GO/NO-GO:** GO if all pass. NO-GO otherwise.

## Step 10 — Rollback and recovery
- **App:** redeploy prior Hostinger build (`1fb80886`). Preserves DB.
- **Conversion rollback:** re-insert owner, delete admin for `9430cf19` (owner-approved, time-boxed).
- **Contract rollback:** owner functions dropped — restore from migration source (owner-approved). `owner_account_activity` preserved.
- **Never:** activate disabled QA accounts; delete audit; re-grant `assign_owner_role` (re-opens P0).

---

## Dependency summary
1. Preflight → 2. Compat deploy → 3. Expand → 4. Last-admin → 5. Convert → 6. Verify admin → 7. Owner-free deploy → 8. Contract → 9. Postflight → 10. Rollback.
- Last-admin (4) BEFORE convert (5): verified.
- Expand (3) BEFORE owner-free code (7): required.
- Convert (5) BEFORE contract (8): required.
- Owner-free code (7) BEFORE contract (8): safe (owner unused, admin highest).
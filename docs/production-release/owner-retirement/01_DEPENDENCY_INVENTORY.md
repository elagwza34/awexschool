# Owner Retirement — Complete Dependency Inventory (Phase 1)

**Repository:** `D:\Projects-code\liveschool` · **Production:** `1fb80886` (main) · **Supabase:** `ttldhvtrhsaiqxddcdwa`

**Method:** Full grep audit of `src/`, `supabase/migrations/`, `tests/`, config. No blind search-and-replace. Each reference classified.

## Critical architectural distinction
`ownerClient()` in `src/lib/supabase/server.ts` is **NOT** an Owner-role dependency. It is the **service-role privileged client** used by Admin/Manager/Owner for all privileged operations (catalog, finance, teachers, assignments, etc.). Renaming/removing it would break the entire admin surface. It is classified as **Legacy naming (safe to rename, NOT owner-role removal)**.

Owner-role dependencies are the `roles.includes("owner")`, `requireOwner()`, `/owner` routes, `ownerOnly` links, and owner-specific RPCs/tables/functions.

## Classification legend
- **[A] Active dependency** — requires migration (expand-contract).
- **[L] Legacy code** — safe to remove in contract phase.
- **[H] Historical/audit** — must be preserved (applied migrations, audit tables).

---

## 1. Frontend — Owner-role dependencies

| File | Reference | Class |
|---|---|---|
| `src/features/auth/dashboard-roles.ts` | `{ role: "owner", label: "صلاحيات المالك" }`; `ownerOnly` links; `roles.includes("owner")`; `"/owner"` path; `primaryRole === "owner"` | [A] |
| `src/features/auth/route-access.ts` | `adminRoles = Set(["admin","manager","owner"])`; `pathname === "/owner"`; owner redirect | [A] |
| `src/features/auth/account-actions.ts` | `requireOwner()`; `roles.includes("owner")`; `ownerClient()` (privileged); `"/owner"` destination | [A] (requireOwner) / [L] (ownerClient naming) |
| `src/features/auth/owner-administration-actions.ts` | `requireOwnerSession()`; `roles.includes("owner")`; `owner_change_managed_account` RPC; `/owner` redirects | [A] |
| `src/features/auth/auth-redirect.ts` | `loginDestinations` regex includes `owner` | [A] |
| `src/shared/components/layout/portal-boundary.tsx` | `role === "admin" && roles.includes("owner")` | [A] |
| `src/shared/components/layout/live-portal-navigation.tsx` | `roles.includes("owner")`; `pathname === "/owner"`; owner in role arrays | [A] |
| `src/shared/components/layout/site-header.tsx` | `dashboardPath` regex includes `owner` | [A] |
| `src/proxy.ts` | `portalPath` regex includes `owner$`; `getOwnerCode`/`ownerCookie` (Site Lock — NOT role) | [A] (regex) / [L] (Site Lock naming) |
| `src/features/finance/operations.ts` | `owner = ["owner"]`; owner-only finance ops | [A] |
| `src/features/finance/finance-workspace.tsx` | `roles.some(role=>["owner","admin",...])` | [A] |
| `src/dashboards/admin/components/owner-accounts.tsx` | Owner account management UI | [A] |
| `src/dashboards/admin/components/admin-permissions.tsx` | `ownerWorkspace ? "/owner" : "/admin/permissions"` | [A] |
| `src/dashboards/admin/pages/overview.tsx` | imports `OwnerAccounts` | [A] |
| `src/dashboards/admin/pages/admin-module.tsx` | `ownerClient()` privileged | [L] |
| `src/app/(portals)/owner/` | Owner dashboard route | [A] |
| `src/app/account/page.tsx` | `roles.includes("owner") ? ownerClient()` | [A] |

## 2. Frontend — `ownerClient()` (privileged client, NOT owner-role)

Used in ~25 files as the service-role client: `teacher-onboarding-actions`, `teacher-applicant-signup`, `admin-teacher-actions`, `application-actions`, `catalog-admin-actions`, `teacher-courses`, `live-assignments`, `live-assignment-actions`, `live-assignment-access`, `admin-learning-groups`, `teacher/profile`, `live-operations-section`, `admin/catalog`, `admin/teachers`, `admin/teacher-applications`, `admin-module`, `owner-accounts`, `account/page`.
**Class [L]** — rename to `privilegedClient`/`serviceClient` in a separate refactor; NOT owner-role removal.

## 3. Database — Owner-role dependencies (migrations)

| Migration | Reference | Class |
|---|---|---|
| `20261119195502_liveschool_foundation.sql` | `('owner','المالك')` role catalog | [A] |
| `20261122143000_separate_owner_from_learner_roles.sql` | `assign_owner_role()`; owner/learner separation | [H] (applied) |
| `20261123100000_save_learning_group.sql` | `role_code in ('admin','owner')` | [A] |
| `20261123110000_unify_teacher_onboarding.sql` | `role_code in ('admin','owner')` | [A] |
| `20261124010000_unified_database_reconciliation.sql` | role catalog; `assign_owner_role`; `('admin','owner')` arrays (5×) | [H] (applied, canonical) |
| `20261126170000_phase02_authorization_isolation.sql` | owner in role arrays (6×); `proowner='postgres'` checks | [A] (arrays) / [H] (proowner) |
| `20261127120000_customer_service_scope.sql` | `has_active_role(...,array['owner'])` | [A] |
| `20261127130000_owner_administration.sql` | `owner_account_activity` table; `owner_change_managed_account`; `owner_service_assignment_queue`; RLS | [A] |
| `20261128105156_manage_class_sessions.sql` | `has_active_role(...,array['owner','admin'])` | [A] |
| `20261128150000_messaging.sql` | `messaging_active(...,array['owner','admin'])`; owner-only admin queue | [A] |
| `20261128160000_exam_core.sql` | `messaging_active(...,array['owner'])`; owner flags | [A] |
| `20261128170000_finance_core.sql` | owner-only finance RPCs; `array['owner','admin']` | [A] |
| `20261128170100_finance_access.sql` | owner-only; `array['admin','owner']` | [A] |
| `20261128170200_finance_receipts.sql` | `array['owner','admin']` | [A] |
| `20261128170400_finance_reads.sql` | `array['owner','admin']`; owner-only | [A] |
| `20261128170600_finance_accounting.sql` | owner-only | [A] |
| `20261128180000_reporting_activity.sql` | `has_active_role(...,array['owner'])`; `array['owner','admin','manager']` | [A] |
| `20261201120000_remedial_classes.sql` | `array['owner']` (3×) | [A] |
| `20261201122000_remedial_messaging.sql` | `array['owner','admin']` | [A] |
| `20261204124500_teacher_applicant_auth.sql` | `array['admin','owner']` | [A] |
| `20261205120000_remedial_sessions.sql` | `has_active_role(...,array['owner','admin'])`; `class_sessions_one_owner` constraint (NOT role) | [A] (array) / [L] (constraint name) |
| `20261205130000_disable_owner_bootstrap_rpc.sql` | revokes `assign_owner_role` | [H] (applied/pending) |

## 4. Tests & fixtures

| File | Reference | Class |
|---|---|---|
| `tests/live-auth.spec.ts` | `/owner/permissions`, `/owner/settings`, `/owner` | [A] |
| `tests/assignments.spec.ts` | owner role switch | [A] |
| `tests/database/messaging.test.mjs` | `owner` role in array | [A] |
| `tests/database/finance-browser.test.mjs` | `actor("owner")` | [A] |
| `tests/phase-01-preview.spec.ts` | `/owner` routes absent | [A] |
| `tests/acceptance/dashboard-readonly.acceptance.ts` | owner role | [A] |
| `tests/permissions.spec.ts` | `/owner` navigation | [A] |
| `tests/security/phase02-authorization.mjs` | owner role setup | [A] |
| `tests/site-access.spec.ts` | `ownerCode` (Site Lock — NOT role) | [L] |
| `tests/unit/conversation-link.test.mjs` | `/owner` destination | [A] |
| `tests/unit/callback-owner-guard.test.mjs` | owner bootstrap guard | [H] (security test) |

## 5. Owner-specific DB objects to retire (contract phase)
- Table `public.owner_account_activity` (audit — **preserve as [H]**, do not drop).
- Functions `public.assign_owner_role(uuid)`, `public.owner_change_managed_account(...)`, `public.owner_service_assignment_queue()`.
- Role catalog entry `('owner','المالك')` in `public.roles`.
- Owner entries in `account_roles` for the 1 active + 6 disabled QA accounts.

## 6. Must-preserve (historical/audit)
- All applied migration files (byte-for-byte).
- `owner_account_activity` audit rows.
- `supabase_migrations.schema_migrations` ledger.
- The 6 disabled QA owner accounts (do not activate; remove owner assignment only in contract phase).

## Summary counts
- Frontend owner-role files: ~16 [A] + ~25 [L] ownerClient naming.
- DB migrations with owner-role refs: ~22 [A]/[H].
- Test files: ~11 [A]/[H].
- Owner-specific DB objects: 3 functions + 1 table + 1 role catalog entry + 7 account assignments.
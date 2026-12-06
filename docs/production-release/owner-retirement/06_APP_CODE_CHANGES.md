# Application Code Changes (Phase 6) — PLANNED, NOT EXECUTED

**Status:** These are the planned contract-phase code changes. They are NOT applied locally because they depend on the DB expand migration (Stage A) being applied first. Applying them now would break the build/runtime against the current DB.

## Contract-phase code changes (after DB expand migration)

### 1. Role guards
- `src/features/auth/account-actions.ts`: `requireOwner()` → `requireAdmin()` (check `roles.includes("admin")`).
- `src/features/auth/owner-administration-actions.ts`: `requireOwnerSession()` → admin guard; merge into admin actions.
- `src/features/auth/route-access.ts`: remove `owner` from `adminRoles`; remove `/owner` special-case (redirect to `/admin`).

### 2. Owner-role checks → admin
- Replace `roles.includes("owner")` with `roles.includes("admin")` in: `dashboard-roles.ts`, `portal-boundary.tsx`, `live-portal-navigation.tsx`, `account/page.tsx`, `finance-workspace.tsx`, `finance/operations.ts`.
- Remove `ownerOnly` link filter (or make admin-only).

### 3. Owner routes
- Remove `src/app/(portals)/owner/` route (or redirect `/owner` → `/admin`).
- Update `dashboard-roles.ts` `"/owner"` path → remove; `primaryRole === "owner"` → admin.
- Update `site-header.tsx`, `auth-redirect.ts`, `proxy.ts` regexes to drop `owner`.

### 4. Owner-specific UI
- Remove `src/dashboards/admin/components/owner-accounts.tsx` (or merge into admin).
- Update `admin-permissions.tsx`: `ownerWorkspace ? "/owner" : ...` → `/admin/permissions`.
- Update `overview.tsx`: remove `OwnerAccounts` import.

### 5. ownerClient (privileged client) — SEPARATE refactor
- `ownerClient()` is the service-role client, NOT owner-role. Renaming to `privilegedClient`/`serviceClient` is a separate, optional refactor (~25 files). Do NOT couple with owner-role removal.

### 6. Tests
- Update `tests/live-auth.spec.ts`, `permissions.spec.ts`, `assignments.spec.ts`, `phase-01-preview.spec.ts`, `admin-navigation.spec.ts`, `conversation-link.test.mjs`, `dashboard-readonly.acceptance.ts`, `messaging.test.mjs`, `finance-browser.test.mjs` to use admin instead of owner.
- Keep `callback-owner-guard.test.mjs` as security evidence [H].

## Sequencing
1. Deploy compatibility code (admin-inclusive, owner still works) — Stage A.
2. Owner applies expand migration.
3. Convert account (Phase 4).
4. Owner applies contract migration (Phase 5 Stage C).
5. Deploy owner-free code (this phase).
6. Full regression (Phase 7).
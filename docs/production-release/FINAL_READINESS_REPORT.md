# LiveSchool — Final Production Readiness Report

## 1. Current Production State

### Verified facts (from repository evidence)
- Documented production baseline: `a25844f` (per `docs/production-completion/12_PRODUCTION_RELEASE_LOG.md`).
- Local `main` HEAD: `1fb8088`, 6 commits ahead of baseline:
  - `42efe0e` Integrate remedial class sessions and attendance
  - `9ea8471` Extend read-only remedial release checks
  - `ebac32f` Add admin chat sidebar
  - `41989a4` Complete auth fix and release documentation
  - `6bf180b` **Disable public owner bootstrap and harden owner actions**
  - `1fb8088` Unify dashboard navigation, payments and notifications
- Owner Bootstrap fix commit `6bf180b` is present in local git history:
  - Deletes `src/features/auth/owner-bootstrap.ts` (the only caller of `assign_owner_role`).
  - Adds migration `20261205130000_disable_owner_bootstrap_rpc.sql`.
  - `grep -r assign_owner_role src/` returns **no matches** in the release candidate.

### Unknowns (require owner/production access)
- Actual Hostinger deployed SHA (no dashboard/API access).
- Current production `assign_owner_role` grants (no production query access).
- Current role state of the P0 test account (no production query access).
- Whether migration `20261205130000` is already applied (no ledger access).

## 2. Security Hotfix — Readiness

| Item | Status |
|---|---|
| Code removes Owner Bootstrap (`6bf180b`) | VERIFIED (git) |
| Release candidate does not call `assign_owner_role` | VERIFIED (grep) |
| Migration prepared with precondition | VERIFIED (local) |
| Preflight/postflight prepared (read-only) | VERIFIED (local) |
| Deployed app is bootstrap-free | BLOCKED (no Hostinger access) |
| Migration applied to production | BLOCKED (owner must execute) |
| P0 test account confirmed Student-only | BLOCKED (no production query) |

**Critical ordering:** Deploy bootstrap-free code FIRST, then apply the migration.
The currently deployed `a25844f` still calls `assign_owner_role`; applying the migration
first would make owner auto-bootstrap return "failed".

## 3. UX Release — Readiness

| Item | Status |
|---|---|
| Remedial class membership + guardian scope | VERIFIED (405 unit + 6 SQL) |
| Teacher scheduling restricted to management | VERIFIED (unit + RPC) |
| Chat routes + persistence + unread + finance | VERIFIED (SQL contract) |
| No SQL required for UX | VERIFIED |
| Realtime WebSocket delivery | NOT TESTED (no fixture) |
| Authenticated production E2E | NOT TESTED (no access) |
| Authenticated Playwright | BLOCKED (no QA sessions) |

## 4. Required SQL Migrations

| Filename | Purpose |
|---|---|
| `sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/migration.sql` | Revoke `assign_owner_role(uuid)` from all roles |

No other migrations are required for this release. UX changes are frontend-only.

## 5. Manual Execution Sequence (owner)

1. **Preflight:** Run `01_DISABLE_OWNER_BOOTSTRAP/preflight.sql`. Confirm:
   - `function_exists` = true, grants = service_role only, owner_count >= 1, no mixed owner/learner.
2. **Deploy code first:** Deploy the release candidate (bootstrap-free) and verify SHA.
3. **Migration:** Run `01_DISABLE_OWNER_BOOTSTRAP/migration.sql`. Expect `REVOKE ALL`.
4. **Postflight:** Run `01_DISABLE_OWNER_BOOTSTRAP/postflight.sql`. Confirm:
   - `remaining_execute_grants` = `[]`, owner_count unchanged, owner accounts identical.

## 6. Deployment Sequence & Rollback

1. Confirm current production SHA (owner).
2. Verify candidate diff (8 modified + 2 new files; no SQL for UX).
3. Deploy release candidate to Hostinger (`main` push triggers auto-deploy) — **requires approval**.
4. Verify deployed SHA and smoke-test routes.
5. Owner applies migration (step 5 above).
6. **Rollback:** Redeploy retained build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c`.
   - App rollback does NOT reverse the migration; re-grant only if legacy bootstrap is restored.

## 7. Verification Results

| Check | Classification |
|---|---|
| TypeScript | LOCAL PASS |
| ESLint | LOCAL PASS (0 errors, 7 pre-existing warnings) |
| Production build | LOCAL PASS |
| Unit tests (405) | LOCAL PASS |
| Isolated PostgreSQL/RLS (6 contracts) | LOCAL PASS |
| Owner Bootstrap code removal | LOCAL PASS (git) |
| Handoff SQL syntax + precondition | LOCAL PASS (precondition abort verified) |
| Hostinger deployed SHA | BLOCKED |
| Production RPC grants | BLOCKED |
| P0 account role state | BLOCKED |
| Realtime WebSocket | NOT TESTED |
| Authenticated Playwright | BLOCKED |
| Production E2E | NOT TESTED |

## 8. Final GO / NO-GO

**NO-GO.**

### Evidence-based blockers
1. Hostinger deployed SHA unverified.
2. Production `assign_owner_role` grants unverified.
3. Migration `20261205130000` not applied (owner must execute).
4. P0 test account role state unverified in production.
5. Authenticated browser tests blocked (no QA sessions).
6. Realtime delivery not tested (no fixture).

### Path to GO
1. Owner confirms Hostinger deployed SHA.
2. Owner deploys bootstrap-free release candidate (after approval).
3. Owner runs preflight → migration → postflight and supplies output.
4. Owner confirms P0 test account is Student-only via read-only query.
5. Configure `LIVESCHOOL_QA_STATE_DIR`; run authenticated Playwright read-only.
6. Run local Supabase Realtime fixture; verify WebSocket delivery + unread + revocation.
7. Explicit deployment approval.

### Preserved constraints
- Legacy Owner retained (no retirement in this release).
- Admin remains highest-role transition target (separate project).
- No production SQL executed by agent. No push/deploy. No migration history changes.
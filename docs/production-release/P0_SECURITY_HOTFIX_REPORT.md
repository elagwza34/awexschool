# P0 Security Hotfix — Final Report

## Candidate Commit
- **Branch:** `hotfix/owner-bootstrap-minimal`
- **Commit:** `f5031317a4c2f7db2e1abfd6ebd8481161d2d020`
- **Base:** `a25844f` (documented production baseline)
- **Type:** Security-only. No UX, messaging or remedial changes.

## Changed Files (6 files, +28 / -46)
| File | Change |
|---|---|
| `src/features/auth/owner-bootstrap.ts` | **DELETED** (24 lines) — the only caller of `assign_owner_role` |
| `src/app/account/callback/route.ts` | Removed `bootstrapOwner` import and call |
| `src/features/auth/account-actions.ts` | Removed `bootstrapOwner` import/calls in `verifySignupCode`; hardened `requireOwner` |
| `supabase/migrations/20261205130000_disable_owner_bootstrap_rpc.sql` | **NEW** — revokes `assign_owner_role(uuid)` from all roles |
| `tests/unit/callback-owner-guard.test.mjs` | Updated: asserts no owner assignment on confirmation |
| `tests/unit/phase02-auth-actions.test.mjs` | Updated: OTP never provisions ownership |

## Verification Evidence (LOCAL PASS)
| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | PASS — 0 errors |
| ESLint | PASS — 0 errors, 0 warnings |
| Production build (`next build`) | PASS — compiled successfully |
| Unit tests | PASS — 380/380 |
| Isolated PostgreSQL/RLS contracts | PASS — 5/5 (finance, exam, reporting, remedial, teacher intake) |
| `grep -r assign_owner_role src/` | No matches — RPC no longer called |
| `grep -r bootstrapOwner src/` | No matches — bootstrap removed |

## Security Properties Confirmed
1. **Registration cannot create privileged roles:** `create_account_profile` trigger only assigns `parent` or `student` (migration `20261119201120`).
2. **Email confirmation cannot trigger Owner provisioning:** `callback/route.ts` no longer imports or calls `bootstrapOwner`.
3. **OTP verification cannot provision Owner:** `verifySignupCode` no longer calls `bootstrapOwner`; tests assert `ownerClient` is never invoked.
4. **Legitimate Owner retains access:** The migration only revokes the `assign_owner_role` RPC; it does NOT modify `account_roles` data. The existing Owner account is untouched.
5. **No legitimate workflow needs the revoked permission:** `assign_owner_role` was only called by the deleted `owner-bootstrap.ts`. `addUser` uses `assign_created_account_role` (a different RPC, unchanged).

## Migration Compatibility
- The migration revokes EXECUTE on `assign_owner_role(uuid)` from PUBLIC, anon, authenticated, service_role.
- **Ordering:** Deploy the bootstrap-free code FIRST, then apply the migration. The currently deployed `a25844f` still calls `assign_owner_role`; applying the migration first would make owner auto-bootstrap return "failed" (the legitimate Owner already exists, so no data loss, but the deployed app would log a benign failure).
- The release-candidate code does not call the RPC, so it tolerates the migration.

## Rollback Plan (SECURE — keeps the RPC disabled)
- **Default rollback = application redeploy only. The migration stays applied.**
  Redeploy the retained Hostinger build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c` (the `a25844f` build).
- **Do NOT re-grant `assign_owner_role` as a default rollback.** Re-granting re-opens the P0
  privilege-escalation vector.
- **Why the app redeploy is safe with the RPC revoked:** the previous app's `bootstrapOwner()`
  calls the revoked RPC, gets an error, returns `"failed"`, and the callback redirects to
  `/account?message=owner` — a benign no-op. The legitimate Owner already exists and logs in
  normally. Automatic Owner Bootstrap stays disabled (the intended end state).
- **Emergency-only re-grant (owner-approved, time-boxed, NOT default):**
  ```sql
  -- Re-opens the P0 vector. Only if the legitimate Owner is locked out.
  GRANT EXECUTE ON FUNCTION public.assign_owner_role(uuid) TO service_role;
  ```
- No data is destroyed; the migration only revokes a privilege.

## Manual SQL Execution Instructions (owner)
1. **Preflight:** Run `docs/production-release/sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/preflight.sql`. Confirm `function_exists`=true, grants=service_role only, owner_count>=1, no mixed owner/learner.
2. **Deploy code first:** Deploy commit `f503131` and verify the Hostinger SHA.
3. **Migration:** Run `docs/production-release/sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/migration.sql`. Expect `REVOKE ALL`.
4. **Postflight:** Run `docs/production-release/sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/postflight.sql`. Confirm `remaining_execute_grants`=`[]`, owner_count unchanged.

## Exact Deployment Order (owner-executed)
1. **Owner runs preflight SQL** — `sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/preflight.sql`. Confirm expected state.
2. **Approved security-only code is deployed** — commit `f503131` (requires explicit approval).
3. **Verify deployed SHA and authentication** — confirm Hostinger reports `f503131`; smoke-test login.
4. **Owner manually runs migration SQL** — `sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/migration.sql`.
5. **Owner manually runs postflight SQL** — `sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/postflight.sql`.
6. **Confirm expected permissions and legitimate Owner access** — `remaining_execute_grants`=`[{grantee: postgres}]`, `service_role_can_execute`=false, owner_count unchanged (7), Owner "Mahmoud" login works.

## Verified Production Facts vs Assumptions
### Verified (repository / local evidence + owner production preflight)
- Commit `f503131` exists on `hotfix/owner-bootstrap-minimal`, based on `a25844f`.
- `grep -r assign_owner_role src/` = no matches in the hotfix.
- 380/380 unit tests, 5/5 SQL contracts, clean TypeScript/ESLint/build.
- Migration `20261205130000` revokes `assign_owner_role(uuid)` from PUBLIC, anon, authenticated, service_role (NOT postgres).
- `create_account_profile` trigger only assigns parent/student.
- **Production (owner preflight):** `assign_owner_role` EXECUTE = postgres only; service_role cannot call it; 1 active Owner "Mahmoud"; no mixed owner/learner accounts.

### Assumptions / Unverified (require owner)
- Hostinger deployed SHA is `a25844f` (documented, not confirmed live).
- Migration `20261205130000` not yet applied (ledger not read).
- Specific P0 test account's individual role row (containment inferred from `accounts_with_owner_and_learner` = `[]`).

## Production Preflight Evidence (owner-supplied, actual)
The owner ran `preflight.sql` against production. Actual results:
- `function_exists` = `true`, `function_security_definer` = `true`, `search_path` = `""`.
- `current_execute_grants` = `[{grantee: postgres}]` — **postgres only**. `service_role` does **NOT** have EXECUTE.
- `owner_account_count` = 7: 1 active legitimate Owner (`9430cf19-4c39-454f-a96e-6184de3c4c21`, "Mahmoud") + 6 disabled QA accounts.
- `accounts_with_owner_and_learner` = `[]` — no account mixes owner with student/parent.

### Key findings
1. **The app already cannot call `assign_owner_role`.** Production grants EXECUTE only to `postgres`, not `service_role`. The application's `ownerClient()` (service_role key) gets `insufficient_privilege`. The P0 vector is already contained at the DB level.
2. **The migration is safe and additive.** It revokes from `PUBLIC, anon, authenticated, service_role` — none of which currently hold EXECUTE. It does **not** revoke from `postgres`, so the owner retains direct SQL Editor access.
3. **Postflight expectation corrected:** after migration, `remaining_execute_grants` = `[{grantee: postgres}]` (NOT empty). The owner keeps direct access; the app keeps none.
4. **P0 test account containment confirmed at data level:** `accounts_with_owner_and_learner` = `[]` means no student/parent holds owner. The corrected test student is not in the owner list.
5. **6 disabled QA owner accounts** are inert (status=disabled). Cleanup is optional and out of scope for this hotfix.

## Deployment Gate Analysis

### Hostinger production SHA verification — BLOCKED
No Hostinger dashboard/API access. The owner must confirm the deployed SHA via
hPanel → Deployments (or the Hostinger API). **Do not deploy until confirmed.**

### Overwrite risk (critical)
The hotfix `f503131` is based on `a25844f` and contains ONLY 6 security files.
- If production SHA = `a25844f` → deploying `f503131` is a clean forward step.
- If production SHA is AHEAD of `a25844f` (e.g., includes `42efe0e` remedial
  sessions, `ebac32f` admin chat, etc.) → deploying `f503131` would **overwrite**
  those newer changes (regression).
- **If the SHA is not `a25844f`, do NOT deploy `f503131` directly.** Instead,
  cherry-pick the security commit onto the actual production commit:
  ```bash
  git checkout -b hotfix/owner-bootstrap-rebased <ACTUAL_PRODUCTION_SHA>
  git cherry-pick f503131
  # resolve any conflicts, re-run tests, then deploy
  ```

### Effective-privilege confirmation
The preflight now reports BOTH direct grants (`information_schema`) AND effective
privileges (`has_function_privilege` for postgres/service_role/authenticated/anon,
plus a PUBLIC check). This accounts for privileges inherited via PUBLIC or role
membership. Expected: postgres=true, all others=false.

### Security-only deployment procedure (owner, after SHA confirmation)
```bash
# 1. Confirm clean working tree and on the hotfix branch
git checkout hotfix/owner-bootstrap-minimal
git status            # must be clean
git log --oneline -1  # must show f503131

# 2. Push triggers Hostinger auto-deploy (REQUIRES EXPLICIT APPROVAL)
git push origin hotfix/owner-bootstrap-minimal:main

# 3. Verify Hostinger reports the new SHA and login works
# 4. Owner runs migration.sql then postflight.sql in Supabase SQL Editor
```
Do NOT run `git push` without explicit approval.

### Legacy Owner preservation
The migration does not modify `account_roles` data. The active Owner
(`9430cf19-4c39-454f-a96e-6184de3c4c21`, "Mahmoud") retains full access.

### Individual test-student postflight
`sql-handoff/01_DISABLE_OWNER_BOOTSTRAP/student-containment-check.sql` (read-only).
Owner fills in the test student's user_id or email; expected: roles=`[student]`,
has_owner_role=false, has_privileged_role=false, status=active.

## Git Comparison & Deployment Recommendation (FINAL)

### Exact SHAs
| Ref | SHA |
|---|---|
| `origin/main` | `1fb808868e652d11bf6d91bb33f4c1a4960457c4` |
| local `main` | `1fb808868e652d11bf6d91bb33f4c1a4960457c4` (== origin/main) |
| hotfix candidate | `f5031317a4c2f7db2e1abfd6ebd8481161d2d020` |
| baseline `a25844f` | `a25844fd2ab75239fbb8e56ff57ba379b3342e3c` |

### Critical finding: the security fix is ALREADY in origin/main
- `origin/main` (`1fb8088`) is **6 commits ahead** of `a25844f`.
- Commit `6bf180b` ("Disable public owner bootstrap and harden owner actions") **is in origin/main**.
- Current `main` working tree: `owner-bootstrap.ts` deleted, no `assign_owner_role`/`bootstrapOwner` references, migration `20261205130000` present.
- **The hotfix `f503131` is NOT a fast-forward from `origin/main`** (main is ahead). Deploying it would require a force-push (FORBIDDEN) or a redundant merge.

### Recommendation
- **Do NOT deploy `f503131`.** It is based on the outdated `a25844f` baseline and cannot fast-forward.
- The security fix is already in `origin/main` (`1fb8088`).
- Owner confirms the Hostinger SHA:
  - **If Hostinger >= `6bf180b`:** security fix already live → only run the migration.
  - **If Hostinger < `6bf180b` (e.g., `a25844f`):** deploy `origin/main` (`1fb8088`) — a clean fast-forward from `a25844f` (1fb8088 descends from a25844f). This brings the security fix plus the 5 newer commits (remedial, admin chat, auth fix, dashboard unification).

### Candidate isolation (requirement #8)
`f503131` contains ONLY 6 security files (callback, account-actions, owner-bootstrap deleted, migration, 2 tests). No UX/chat/remedial/Owner-retirement. **But it is not the deployable artifact** because it cannot fast-forward.

### Fast-forward-only deployment (no force push)
- The only fast-forward path is `a25844f` → `1fb8088` (deploy `main`).
- `origin/main` is already at `1fb8088`; no `git push` is needed. The owner triggers a Hostinger redeploy of `main`.
- If a push is ever needed, use fast-forward-only (no `--force`, no `+ref`):
  ```bash
  git push origin main:main   # succeeds only if fast-forward; no force
  ```

### Expected before/after SHAs (if Hostinger is at a25844f)
- **Before:** `a25844fd2ab75239fbb8e56ff57ba379b3342e3c`
- **After:** `1fb808868e652d11bf6d91bb33f4c1a4960457c4`

### Security regression (final candidate state)
- TypeScript: PASS (0 errors).
- Security unit tests (`callback-owner-guard`, `phase02-auth-actions`): 21/21 PASS.

## Application Deployment — VERIFIED
Owner confirmed Hostinger production:
- **Current:** `1fb80886` (main), Completed / Current.
- **Previous:** `6bf180b5`.
- The Owner Bootstrap removal (`6bf180b`) is in the current deployed commit history.
- **Application deployment gate: VERIFIED.** No further code deployment is required.

## Migration Necessity & Safety Assessment
- Direct EXECUTE grants (owner preflight): **postgres only**. `service_role`, `authenticated`, `anon` have NO direct EXECUTE.
- PUBLIC: not present in direct grants → no PUBLIC EXECUTE.
- **The migration is effectively a NO-OP** for `PUBLIC, anon, authenticated, service_role` (they already cannot execute).
- **Still SAFE** (idempotent revoke of non-existent grants) and **recommended as defense-in-depth** to prevent any future accidental grant.
- The migration does **NOT** revoke from `postgres` → the owner retains direct SQL Editor access.
- **Owner must run the ENHANCED preflight** (with `has_function_privilege`) to confirm effective privileges before/after.

## P0 Closure Criteria
The P0 security hotfix can be **CLOSED** after the owner completes:
1. Enhanced preflight (effective EXECUTE: postgres=true, all others=false).
2. `migration.sql` (revoke from PUBLIC, anon, authenticated, service_role).
3. `postflight.sql` (remaining grants = `[{grantee: postgres}]`; owner_count unchanged; no mixed owner/learner).
4. `student-containment-check.sql` (affected test student: roles=`[student]`, has_owner=false, has_privileged=false).

## Historical Exposure (separate uncertainty)
The window between the P0 incident and the deployment of `6bf180b` remains a **historical exposure** that cannot be retroactively closed by this hotfix. It is tracked separately and does not block closure of the current containment.

## Unverified Production Facts (require owner)
- Actual Hostinger deployed SHA (no dashboard access).
- Current production `assign_owner_role` grants (no production query access).
- P0 test account current role state (no production query access).
- Whether migration `20261205130000` is already applied (no ledger access).

## Final GO / NO-GO

**GO for P0 closure — PENDING owner SQL verification.**

- **Application deployment: VERIFIED** (production `1fb80886`, main; `6bf180b` in history).
- **DB containment: already effective** (service_role cannot call `assign_owner_role`; postgres-only EXECUTE).
- **Migration: safe, effectively a no-op, recommended as hardening.**

The P0 security hotfix can be **CLOSED** once the owner runs, in order:
1. Enhanced `preflight.sql` (confirm effective EXECUTE: postgres=true, others=false).
2. `migration.sql`.
3. `postflight.sql` (expect `remaining_execute_grants`=`[{grantee: postgres}]`).
4. `student-containment-check.sql` (expect Student-only).

No further code deployment is required. No production changes have been made by the agent.
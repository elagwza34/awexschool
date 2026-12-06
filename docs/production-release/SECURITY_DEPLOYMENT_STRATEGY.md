# Security-Only Deployment Strategy (FINAL)

## 1. Actual Production SHA
**Cannot be determined without Hostinger access.** Documented baseline: `a25844fd2ab75239fbb8e56ff57ba379b3342e3c` (Hostinger build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c`, per `14_PRODUCTION_MIGRATION_VERIFICATION.md`).
**Owner action:** hPanel → Websites → liveschool.awexen.com → Deployments → read the latest completed build SHA.

## 2. Hostinger Deployment Mechanism (from project docs)
- Hostinger is **Git-connected to `main`**; **a push to `main` triggers auto-deploy** (`12_PRODUCTION_RELEASE_LOG.md`, `DEPLOYMENT_PREPARATION.md`).
- Build command: `next build --webpack` (no DB migration step).
- hPanel → Deployments shows retained builds with **Roll back** to a prior build.
- **No evidence in the repo that Hostinger deploys an arbitrary branch/commit without changing `main`.**
- **Owner action:** confirm in hPanel → Git whether a non-`main` branch can be deployed. If yes, use the branch path (§3A). If no, use the main path (§3B).

## 3. Deployment Method

### 3A. If Hostinger supports branch deploy (preferred — security-only)
Deploy the isolated candidate branch directly, leaving `main` untouched:
- **Branch:** `hotfix/owner-bootstrap-minimal`
- **Commit:** `f5031317a4c2f7db2e1abfd6ebd8481161d2d020`
- **Base:** `a25844f` (matches documented production baseline)
- **Delta:** 6 security files only (see §4)
- **Owner action:** hPanel → Git → select branch `hotfix/owner-bootstrap-minimal` → Deploy. Verify the build SHA = `f503131`.
- **Prerequisite:** confirm the actual production SHA is `a25844f` (or that `f503131` is compatible). If production is AHEAD of `a25844f`, do NOT deploy `f503131` (it would overwrite newer changes) — use §3B instead.

### 3B. If Hostinger only deploys `main`
The security fix is **already in `origin/main` (`1fb8088`)** via commit `6bf180b`.
- If production SHA < `6bf180b`: deploying `main` (`1fb8088`) is a **clean fast-forward** from `a25844f` (1fb8088 descends from a25844f). This brings the security fix **plus** the 5 newer commits (remedial, admin chat, auth fix, dashboard unification).
- **Owner action:** trigger a Hostinger redeploy of `main` (no `git push` needed — `origin/main` is already `1fb8088`). Verify the build SHA = `1fb8088`.
- **Trade-off:** a strictly security-only fast-forward is NOT possible because `main` has advanced. The owner accepts the 5 bundled commits or defers.

## 4. Changed-Files Comparison (`f503131` vs `a25844f`)
| Status | File |
|---|---|
| M | `src/app/account/callback/route.ts` |
| M | `src/features/auth/account-actions.ts` |
| D | `src/features/auth/owner-bootstrap.ts` |
| A | `supabase/migrations/20261205130000_disable_owner_bootstrap_rpc.sql` |
| M | `tests/unit/callback-owner-guard.test.mjs` |
| M | `tests/unit/phase02-auth-actions.test.mjs` |

No UX, chat, remedial, or Owner-retirement changes.

## 5. Test Results (final candidate state)
| Check | Result |
|---|---|
| TypeScript | PASS (0 errors) |
| Security unit tests (callback-owner-guard, phase02-auth-actions) | 21/21 PASS |
| Full unit suite (hotfix branch) | 380/380 PASS |
| Isolated PostgreSQL/RLS contracts | 5/5 PASS |
| Production build | PASS |

## 6. Safe Rollback (preserves the security fix)
- **Do NOT roll back to `a25844f`** — it lacks the security fix (reintroduces automatic Owner Bootstrap).
- **Rollback target = a build that already has the security fix:**
  - If deployed via §3A: redeploy the `f503131` build (or a prior known-good security build).
  - If deployed via §3B: redeploy the `1fb8088` build (or the retained `01a241f3` build ONLY if it already contains `6bf180b` — verify first).
- The migration stays applied in all cases. Do NOT re-grant `assign_owner_role` (re-opens the P0 vector).
- Emergency-only re-grant (owner-approved, time-boxed): `GRANT EXECUTE ON FUNCTION public.assign_owner_role(uuid) TO service_role;`

## 7. Exact Commands (owner, after approval)
### Branch deploy (§3A)
```bash
# No git push. Owner selects branch in hPanel → Git → Deploy.
# Verify: Hostinger build SHA == f5031317a4c2f7db2e1abfd6ebd8481161d2d020
```
### Main deploy (§3B)
```bash
# origin/main is already 1fb8088; no push needed.
# Owner triggers Hostinger redeploy of main.
# Verify: Hostinger build SHA == 1fb808868e652d11bf6d91bb33f4c1a4960457c4
```
**No force-push. No `git reset`. No history rewrite.**

## 8. Required Execution Sequence
1. Owner confirms actual deployed SHA (hPanel → Deployments).
2. Owner confirms Hostinger branch-deploy capability (hPanel → Git).
3. Deploy approved security-only code (§3A or §3B).
4. Verify deployed SHA + Owner "Mahmoud" login.
5. Owner runs `migration.sql` (Supabase SQL Editor).
6. Owner runs `postflight.sql` (expect `remaining_execute_grants`=`[{grantee: postgres}]`).
7. Owner runs `student-containment-check.sql` (expect Student-only).

## 9. Final GO / NO-GO
**NO-GO (deployment gate not cleared).**

Blocked pending owner confirmation of:
1. Actual Hostinger SHA.
2. Hostinger branch-deploy capability.
3. Explicit deployment approval.

The security fix is code-complete, locally verified, and already present in `origin/main`. The isolated candidate `f503131` is ready for branch deploy if supported. No production changes have been made.
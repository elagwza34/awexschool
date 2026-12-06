# Production Owner→Admin Transition Acceptance Gate (READ-ONLY)

**No production writes. Owner executes ALL SQL manually. No push/deploy without approval.**

## A. Git state (verified read-only)
| Ref | SHA | Note |
|---|---|---|
| `origin/main` | `1fb808868e652d11bf6d91bb33f4c1a4960457c4` | Deployed baseline (Hostinger) |
| `main` (compat) | `2a3dd6d9135aa8ff3ba035e1824b3a1d60e9f330` | 3 commits ahead; **fast-forward descendant** of 1fb8088 |
| `owner-free-phase4` | `a797ece6263bf8fe4d256f13fccaba35a7981f4e` | Owner-free code |

- Compat `main` is a **safe forward update** (descends from `1fb8088`); does not overwrite unrelated deployed changes.
- **Owner must confirm Hostinger SHA = `1fb80886`** before Step 2.

## B. Dependency order (verified on isolated PostgreSQL — `owner-transition.sql` PASS)
1. Preflight → 2. Compat deploy → 3. Expand → 4. Last-admin → 5. Convert → 6. Verify admin → 7. Owner-free deploy → 8. Contract → 9. Postflight → 10. Recovery.
- Last-admin (4) **before** convert (5): verified (convert adds admin, removes owner; no admin-DELETE trigger fires).
- Expand (3) **before** owner-free code (7).
- Convert (5) **before** contract (8).

## C. Conversion preserves auth/profile (verified)
`owner-transition.sql` confirms conversion only INSERTs `admin` + DELETEs `owner` in `account_roles` + audit row. `auth.users` and `profiles` untouched. Identity/profile preserved.

## D. Stale sessions / JWT cannot bypass DB authorization (verified by design)
- `server.ts` reads roles fresh from `account_roles` each request (no JWT role trust).
- RLS/RPCs (`has_active_role`, `messaging_active`) evaluate `auth.uid()` against current `account_roles` + `profiles.status`, not JWT claims.
- A demoted/suspended user's existing JWT still resolves to current DB state → denied.

## E. Authenticated Admin acceptance checklist
### Read-only (no state change)
- [ ] Admin login succeeds; dashboard `/admin` renders.
- [ ] `/admin/settings`, `/admin/permissions`, `/admin/integrations` accessible.
- [ ] Finance `/finance` read + reports visible.
- [ ] Chat `/messages` threads/tickets visible.
- [ ] Remedial `/admin/remedial-classes` list visible.
- [ ] Reports `/reports` visible.
- [ ] Last-admin protection present (attempt read of triggers).
### State-changing (require explicit approval — DO NOT run without approval)
- [ ] User/role management (add/remove user).
- [ ] Staff permissions (delegate/revoke).
- [ ] Teacher onboarding (approve/reject).
- [ ] Course approval (publish/archive).
- [ ] Remedial class create/schedule.
- [ ] Finance delegate/method/enable.
- [ ] Last-admin demotion/suspension **blocked** (negative test).

## F. Recovery per boundary
| Boundary | Recovery |
|---|---|
| Compat deploy | Redeploy `1fb80886` build |
| Expand | Re-run original owner-only function bodies |
| Last-admin | Drop triggers (owner-approved) |
| Convert | Re-insert owner, delete admin for target (time-boxed) |
| Owner-free deploy | Redeploy compat `main` build |
| Contract | Restore owner functions from migration source; audit preserved |
| Lockout | Owner SQL Editor: insert admin for a trusted account (owner-approved) |

## G. SQL Editor file paths & expected outputs
| Step | File (absolute) | Expected |
|---|---|---|
| 1 Preflight | `D:\Projects-code\liveschool\docs\production-release\owner-retirement\sql-handoff\01_CONVERT_OWNER_TO_ADMIN\preflight.sql` | `is_active_owner=true`, `already_admin=false` |
| 3 Expand | `...\sql-handoff\00_EXPAND_ADMIN\` (generate per README) | admin executes all owner-only RPCs |
| 4 Last-admin | `D:\Projects-code\liveschool\supabase\migrations\20261206120000_admin_last_admin_protection.sql` | triggers installed |
| 5 Convert | `...\01_CONVERT_OWNER_TO_ADMIN\migration.sql` | `REVOKE`/insert done |
| 5 Postflight | `...\01_CONVERT_OWNER_TO_ADMIN\postflight.sql` | `has_admin=true`, `has_owner=false` |
| 8 Retire pre | `...\02_RETIRE_OWNER_ROLE\preflight.sql` | `active_owner_count=0`, `active_admin>=1` |
| 8 Retire | `...\02_RETIRE_OWNER_ROLE\migration.sql` | owner dropped |
| 8 Retire post | `...\02_RETIRE_OWNER_ROLE\postflight.sql` | 0 owner, owner gone, admin intact, audit preserved |

## H. FIRST ACTIONABLE OWNER STEP
**Step 1 — Preflight (read-only).**
- Owner runs `01_CONVERT_OWNER_TO_ADMIN\preflight.sql` in Supabase SQL Editor.
- **GO** if `is_active_owner=true`, `already_admin=false`, `profile_status=active`.
- **NO-GO** otherwise (stop; report JSON).

**Gate:** Proceed to Step 2 only after Step 1 GO and Hostinger SHA confirmed = `1fb80886`.
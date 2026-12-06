# Regression Results (Phase 7)

## Baseline (current repo, pre-owner-retirement)
| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | PASS — 0 errors |
| Unit tests (`npm test`) | PASS — 405/405 |

## Planned regression (contract phase, after DB + code changes)
The following must pass before GO. Not yet executed (depends on DB migration + code changes).

| Area | Test | Status |
|---|---|---|
| Admin login | live-auth / auth flow | NOT TESTED |
| Admin dashboard access | admin-navigation | NOT TESTED |
| Account management | account-actions | NOT TESTED |
| Staff permissions | admin-permissions | NOT TESTED |
| Finance | finance-browser | NOT TESTED |
| Messaging | messaging.test | NOT TESTED |
| Remedial classes | remedial-classes.sql | NOT TESTED |
| Scheduling | manage_class_sessions | NOT TESTED |
| Attendance | session attendance | NOT TESTED |
| Teacher onboarding | teacher intake | NOT TESTED |
| Student registration | signup | NOT TESTED |
| Parent registration | signup | NOT TESTED |
| Unauthorized admin access | route-access | NOT TESTED |
| RLS policies | isolated SQL | NOT TESTED |
| RPC authorization | isolated SQL | NOT TESTED |
| Concurrent admin role changes | new test | NOT TESTED |
| Last-Admin protection | new test | NOT TESTED |
| Session revocation | new test | NOT TESTED |
| Zero active owner deps | grep + SQL | NOT TESTED |

## Notes
- Baseline is green. Contract-phase regression is blocked on DB migration (owner-executed) + code changes.
- Last-Admin protection tests (Phase 3) must be added before contract migration.
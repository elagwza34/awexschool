# Release acceptance and owner actions

**NO-GO. Phase 02.4 remains pending.** This candidate is local. Production runtime revision, database parity, authenticated acceptance and current recovery remain unverified.

## Evidence scorecard

| Measure | Current evidence |
| --- | --- |
| Repository inventory | 1,178 of 1,178 baseline and candidate paths are listed. One baseline path was removed in the candidate and retained in the tracker for traceability. |
| Targeted semantic review | 68 of 1,007 non-excluded inventory paths. Within application source, 39 of 434 baseline and candidate source paths. These measures record targeted review and do not establish full workflow coverage. |
| SQL migration inventory and review | 61 of 61 indexed. 8 of 61 received targeted semantic review. The two pending SQL handoffs have isolated contract evidence. |
| Functional production verification | 0 of 12 workflow groups in the functional matrix qualify for current end-to-end production acceptance. Guest HTTP and isolated SQL evidence are recorded separately. |
| Authenticated browser coverage | 0 of 8 planned role journeys. Docker and Podman are unavailable, no local Supabase Auth/Data API listener is running and no approved non-production service or role states were available. |
| Permission test coverage | New reporting contract explicitly covers 6 of 8 project roles and checks anonymous execute denial and suspended-learner denial. It does not establish platform-wide action coverage. |
| Release readiness | Local 2 of 6 evidence gates. Live 0 of 6 complete gates. Commercial launch blocked. |

The scoped reporting test covers Owner, Admin, Manager, Teacher, Student and Parent. Support and Customer Service retain their existing operation scopes and gain no remedial report access from this SQL. The baseline reporting suites remain in the test run. No Supervisor role distinct from Manager was established in the repository.

## Required owner sequence

1. Make an approved isolated Supabase stack or non-production service available, including Auth, PostgREST, Storage and Realtime as needed. Provide fixture configuration through a restricted local channel. Run the acceptance matrix with disposable role accounts in that environment. Do not supply production customer credentials.
2. Provide read-only Hostinger active build SHA, retained rollback artifact and deploy recipe. Supply sanitized database migration/grant/RLS and provider configuration evidence through approved access or exports. Reconcile any manual Owner-retirement rewrites before applying the SQL package.
3. Verify a current encrypted database restore point and Storage recovery. Record retention, the recoverable snapshot time, isolated restoration and validation, and end-to-end RPO/RTO. Preserve the existing recovery objectives and Site Lock.
4. After approval, run [owner SQL preflight and ordered scripts](production-sql/00_README.md) through Supabase SQL Editor. Capture safe postflight results and reconcile the migration ledger. The assignment trigger protects archived work and the report change retains the public RPC contract.
5. Approve and deploy the exact compatible application revision separately after scope, security and build checks. Keep the previous compatible artifact. Run dedicated read-only role acceptance, report and export checks, migration parity and rollback readiness checks. Keep Phase 02.4 pending until those gates pass.
6. Decide messaging queue access for organizations where Owner has been retired, attendance correction states and audit reason, and the commercial rollout policy. Do not expand database rights or unlock production by inference.

[Functional and role matrix](functional-verification.md) · [Verification and production drift](verification.md) · [Remaining lint warnings](lint-dispositions.md) · [Rollback](production-sql/99_ROLLBACK_AND_RECOVERY.md) · [Coverage](coverage.csv)

## Continuation change map

| Scope | Changed production source and tests |
| --- | --- |
| Phase 02.4 | supabase/migrations/20261211130000_include_remedial_reporting_activity.sql, tests/database/reporting-remedial.sql, scripts/test-native-contracts.ps1 |
| Historical Teacher attendance | src/features/attendance/attendance-data.ts, tests/unit/attendance-data.test.mjs |
| Attendance presentation and warnings | src/features/attendance/components/AttendanceKPIGrid.tsx, AttendanceReportsPanel.tsx, AttendanceOverviewCard.tsx, DateRangeFilter.tsx |
| Messaging integration | src/app/(portals)/admin/chat/page.tsx, src/features/messaging/message-workspace.tsx, live-chat.tsx and removal of admin-chat-sidebar.tsx |
| Catalog cleanup | src/app/(portals)/admin/catalog/page.tsx |
| Owner handoff | production-sql/ contains two canonical copies, preflight, per-migration verification, aggregate postflight and rollback/recovery documentation. The assignment migration remains byte-identical to the prior candidate. |

Prior uncommitted remediation is preserved. No historical migration was modified.

# QA execution lanes

| Lane | Command | Scope |
|---|---|---|
| Offline preview | `npm run test:qa:preview` | ESLint, TypeScript, unit suite, isolated production build and a fresh per-engine lock store. Includes Admin guest and chat browser cases. |
| Authenticated read-only | `npm run test:qa:readonly` | Existing loopback server or exact LiveSchool production origin. Eight technical roles across seven dashboard URLs. Uses established QA sessions and never starts a database container. |
| Isolated mutation and persistence | `npm run test:qa:live` for Supabase browser mutations, and `npm run test:qa:sql` for native SQL contracts | Supabase browser tests require an approved disposable local stack and loopback key allowlists. Native SQL starts a fresh local PostgreSQL 17 cluster on 56422 with a synthetic schema and runs finance, exam and reporting contracts. Both paths are isolated from production. |
| Production-safe acceptance | `npm run test:qa:readonly -- --grep "guest boundary"` for the guest control, then the same read-only runner with dedicated QA sessions | Site Lock and route access checks. Safe persistence acceptance requires explicitly identified QA records and the existing role-specific browser workflow. No reset or seed operation is performed by this runner. |

The previous [production acceptance](../dashboard-routing-and-chat/08_PRODUCTION_ACCEPTANCE.md) used a dedicated ten-account QA cohort, separate Auth sessions per role and named test records. It verified messaging persistence and retired every account and academic fixture. Current production acceptance must start with a new or reauthorized dedicated cohort. Use the existing role assignment mechanism and verify each role before creating browser session state. Retire only the identified dedicated accounts and records after acceptance.

## Session inputs

The read-only runner requires active Playwright storage-state files for `owner.json`, `admin.json`, `manager.json`, `customer_service.json`, `support.json`, `teacher.json`, `student.json`, and `parent.json`. Store each file in an access-restricted local directory outside Git. Each should represent a different dedicated QA account, with a valid Site Lock session where applicable. Treat stored browser session data as credentials.

Set `LIVESCHOOL_QA_STATE_DIR` to that absolute directory and `LIVESCHOOL_QA_READONLY=1`. Set `LIVESCHOOL_QA_ORIGIN` to the exact production origin or an approved running loopback origin. Run `npm run test:qa:readonly`. Browser hydration is enabled. Service workers, WebSockets, tracing, screenshots and video are disabled. The request gate permits same-origin GET only. It verifies the server-rendered dashboard and Messages, RTL, and different Owner and Admin access to platform settings. Interactive actions, realtime delivery and persistence require the separate browser and data acceptance lanes.

## Current execution evidence

The guest gate passed against production. The runner lists nine cases. An Owner case failed before browser context creation with the explicit missing QA session setup message. Existing acceptance records show ten old dedicated accounts were retired, and the required session directory is unset. The guarded isolated runner returned `Live QA BLOCKED: Set LIVESCHOOL_LIVE_TESTS=1 only for an approved disposable local Supabase instance.` Neither Docker nor Podman is currently available. The 79 historical authentication-fixture cases and authenticated dashboard acceptance remain open.

The [121-case reconciliation](23_REGRESSION_FAILURE_RECONCILIATION.md) continues to govern historical diagnostic results. Moving read-only access into its own lane does not change failures or assertions in the broad legacy runner.

The native SQL command passed all three contracts and removed its temporary cluster after verified shutdown. The existing native service on port 5432 and the service on the original messaging fixture port 56421 remained untouched. SQL results exercise migrated functions and policy/role behavior with synthetic claims. Full browser Auth, JWT issuance, Realtime and Storage remain separate.

The final authenticated follow-up provisioned a fresh cohort and verified eight live roles. See [authenticated production QA](25_AUTHENTICATED_PRODUCTION_QA.md) for the dashboard checks, read-only runner corrections, settings boundary and QA account retirement.

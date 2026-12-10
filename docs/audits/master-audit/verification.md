# Verification and coverage

## Local

The PowerShell working directory and Git root both resolve to D:/Projects-code/liveschool. Baseline main matched the local origin/main tracking ref at d916ca9fa9576dc03a4ed866ef1cdedc7420be99. The initial tracked tree was clean. Node.js was v24.19.0. Installed Next.js matched package.json at 16.4.6. The existing .next/BUILD_ID predates the assignment change and cannot attest the current revision.

| Check | Result |
| --- | --- |
| QA-01. node node_modules/typescript/bin/tsc --noEmit --incremental false | Exit 0. |
| QA-02. node --test --test-reporter=tap tests/unit/*.test.mjs | Exit 1. 401 reported results, 396 passed, 5 failed, zero skipped. Three files failed to load. The total counts these as failed entries. |
| QA-02. node node_modules/eslint/bin/eslint.js --no-cache src scripts tests next.config.ts | Exit 1. 6 errors and 32 warnings. All six errors are under attendance data loaders. |
| QA-03. Browser | Used installed Playwright Chromium with a fresh context per viewport, JavaScript and service workers disabled, and network limited to same-origin GET. No trace, screen capture, video or stored session. CLI was unavailable. |
| SQL and generated-build lanes | Existing sources inspected selectively. No migration ran. No disposable Auth/Realtime listener or configured approved role-state directory was observed. A clean exact-SHA build would generate workspace artifacts, so it was left pending under the audit constraints. |

The failing unit imports are next/cache in catalog-mutations.test.mjs, next/image in enrollment-configuration.test.mjs and admin-assignment-create-dialog in live-assignments-privacy.test.mjs. Two loaded tests failed. The proxy buffer assertion expected 1,048,577 bytes and read 52,428,801. The owner-free admin assertion expects Admin-only management while the checked-in overview accepts both Owner and Admin. These are distinct from the observed assignment and attendance defects.

## Production

Origin checked was the documented LiveSchool site. Eight simple HTTPS GETs were sent without login or credentials. Home, courses, admin, student and reports returned 401. Login, register and teachers/apply returned 200. The response headers included HSTS, frame denial, CSP and private/no-store. These guest statuses establish gate behavior only.

The same-origin Chromium smoke checked home, login, register and teachers/apply at 375 px and 1440 px. The statuses matched the HTTP checks. All eight rendered Arabic RTL, one h1 and no document-level horizontal overflow. JavaScript hydration, keyboard interaction, visual parity, responsive authenticated portals and assistive technology were outside this smoke.

Supabase returned a permission denial for the production migration ledger. GitHub returned no push workflow runs for the exact local SHA. The exposed Hostinger connector was limited to WordPress tools, and no authorized Node.js deployment inventory was available. Current deployed SHA, database settings, RLS/ACL and job state, Storage quota, SMTP, provider status and deployment logs remain unverified. Production role sessions were unavailable. No production writes, load, authentication attempts or attack simulation were performed. Historical reports in docs record earlier evidence and have their own revisions and scopes.

## Security checks

Used OWASP ASVS 5.0.0 as the control taxonomy. This assessment does not establish ASVS conformance. [OWASP ASVS](https://asvs.owasp.org/)

| ID and area | Evidence and unresolved verification |
| --- | --- |
| SEC-01. Auth and session | getAccount checks the authenticated user, active profile and role lookup. Proxy checks role where the route requires it. Verify recovery expiry, email verification, revocation, disabled accounts, session cookie settings, enumeration and throttling with isolated flows and approved settings evidence. [Server client](../../../src/lib/supabase/server.ts#L39) |
| SEC-02. Authorization | Assignment scope checks course assignments for staff, guardian or enrolled records for learners, and finance eligibility. The privileged mutation path has consistency and grant issues in MA-05/MA-09. Representative remedial migration contains capability-gated RPCs, explicit grants and membership locking. Current inherited policies and cross-role or cross-tenant behavior remain open. [Scope](../../../src/features/assignments/live-assignment-access.ts) [Remedial migration](../../../supabase/migrations/20261201120000_remedial_classes.sql) |
| SEC-03. Application and secrets | Production headers observed. Limited tracked-HEAD path-only scan for recognizable private keys and provider token prefixes returned no paths. .env.local is ignored and its values were not read. Full secret history, error/log redaction, route-level XSS/CSRF/SSRF/injection coverage, lock throttling under replicas, CORS and signed URL behavior remain open. |
| SEC-04. Files and integrations | Manual meeting parser restricts accepted Meet/Zoom shapes and the join page defers URL access to a database RPC. Chat uploads directly to Storage and attempts cleanup on failed send. Structure upload has a confirmed limit mismatch. Verify bucket MIME/size policies, object ownership, cleanup, retention and scoped link delivery in a fixture. [Meeting routes](../../../src/features/integrations/meetings/join-page.tsx) [Chat upload](../../../src/features/chat/chat-workspace.tsx#L101) |
| SEC-05. Dependencies | Public npm security bulk endpoint answered HTTP 200 for 524 package names and their locked versions. Returned ranges matched development-only minimatch 11.0.9 and cross-spawn 7.0.6. Treat registry matches as triage inputs and confirm advisory provenance before assigning exploitability. No matching production dependency was identified by this query. This does not establish absence of vulnerabilities or validate CI image, platform, registry provenance and lockfile integrity. [minimatch advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w) |

## Coverage queue

The CSV contains one row per Git-tracked file. The source scan records direct imports; SQL, docs and non-code rows without targeted inspection remain inventoried. Binary and generated files are marked separately. Latest evidence batches cover discovery, assignment lifecycle, attendance reports, representative Auth/messaging/meetings controls, production guest rendering and operations history.

| Batch | Status and work remaining |
| --- | --- |
| Discovery and inventory | Snapshot recorded. Validate current deployed revision and environment ownership. |
| Assignments and attendance | Latest source paths and negative gate results recorded. Continue role matrix, retention, concurrency and report correctness in user-approved isolated fixtures when available. |
| Auth, permissions, RLS and storage | Representative controls and current access barriers recorded. Review effective grants/policies migration-by-migration, auth lifecycle, audit log access and storage retention. |
| Catalog, content, learning and case operations | Module map and historical requirements recorded. Complete route-by-route field, state, error and handoff review. |
| Exams, finance and reporting | Representative readers and historical gates recorded. Validate transitions, accounting, reporting scope and exports against the exact candidate. |
| UI/UX and performance | Eight guest page visits. Continue role-specific keyboard/focus, dialog validation, accessibility, browser compatibility, query plans and isolated performance baselines. |
| Operations and deployment | Guest production observed. Obtain approved metadata and current backup/monitor evidence. Recheck rollback and asset/Storage recovery. |

Audit-only documents were written under docs/audits/master-audit. Source and existing user work were preserved. Temporary process and browser state was disposable.

## 11 December local candidate evidence

- Remote heads check with git ls-remote confirmed origin main still points to d916ca9fa9576dc03a4ed866ef1cdedc7420be99. This identifies the remote repository revision, while Hostinger runtime SHA remains unverified.
- Fresh production guest GETs returned 200 for /login and /teachers/apply. Home, /admin/attendance, /student/assignments and /reports returned 401. No credentials or production writes were used.
- TypeScript with --noEmit --incremental false exited 0. The unit suite with --test-concurrency=2 reported 430 passed, 0 failed, 0 skipped. Separate focused reruns passed the subsequently added pagination and server-action lifecycle checks.
- The optimized build command npm.cmd run build reached webpack and exited 1 after its worker reported JavaScript heap exhaustion. The host had approximately 509 MiB free physical memory and 189 MiB free virtual memory near the failure. A passing clean build and candidate browser acceptance remain open.
- The isolated database run passed assignment, finance, exam, reporting, enrollment, remedial, teacher intake, account and Owner-transition assertions. The first completed assertion run missed its shutdown deadline. PostgreSQL logs later confirmed a clean shutdown. The runner now allows a longer shutdown interval and checks the fixture listener on timeout.
- Baseline and candidate lint warnings were traced to intentionally unoptimized images, unused imports and props, dormant attendance/chat handlers, and React hook dependencies in the unreferenced AdminChatSidebar component. This review found no route importing that sidebar. The warning is retained pending runtime consumer confirmation. Dormant attendance correction helpers do not currently have a route binding. The audit leaves correction reason persistence and any new administrative action UX open.

Remaining release gates are exact-candidate optimized build, browser acceptance, full semantic and role-permission coverage, production artifact/schema identity, current recovery and commercial readiness. Applying owner SQL is a distinct production action.
- Final isolated SQL retry with the extended teardown window exited 0 and reported server stopped. All 13 contract groups printed PASS. No production migration was executed.

The final ESLint run exited 0 with 0 errors and 23 warnings. The original scoped baseline reported 6 errors and 32 warnings. The last full unit suite passed all 430 results. Three later regression assertions passed in focused runs. The loopback SQL suite then exited 0 after all contract groups passed and the disposable database stopped.
- The serial retry of npm.cmd run build exited 0. Next.js 16.4.6 completed webpack compilation, TypeScript, prerendering and route trace generation. The initial memory failure remains preserved as a host resource observation.

Loopback Chromium smoke against the first successful optimized build exited 0 after five guest login-redirect checks and four Arabic RTL layout checks at 375 and 1440 pixels. The server used an isolated Site Lock path and disabled Supabase configuration. Browser requests were restricted to loopback GET. Authenticated and mutation journeys still require an isolated Auth/Data API/Realtime stack.

Dependency gate after the targeted lockfile update: npm.cmd audit --json reported zero advisories at every severity. Only the semver-compatible development-only resolutions changed, from cross-spawn 7.0.6 to 7.1.2 and minimatch 11.0.9 to 11.0.12. TypeScript exited 0 and the full unit suite then passed 434 results with zero failures. Source and dependency changes are local.

## Database reconciliation checkpoint

The repository contains 59 historical canonical migrations and one new assignment archive guard. Git shows no edits to the previously tracked migration files. The historical production reporting checkpoint recorded 38 ledger entries for an earlier release. The current production ledger request was denied, so the present migration count, order, checksums, effective grants and schema parity remain unknown. The loopback SQL tests validate specific feature contracts and do not constitute a production schema snapshot. See the [migration index](migration-index.csv) and [manual SQL Editor order](owner-assignment-sql.md).

Latest static gate: ESLint exited 0 with 0 errors and 20 warnings after wiring attendance navigation. The earlier failing lint baseline was 6 errors and 32 warnings. Unit tests advanced from 396 passing results and 5 failures at baseline to 434 passing results and zero failures. The change in result count includes restored suites and added regressions.

Final candidate build after the dependency, role registry, and attendance navigation changes exited 0. The combined npm audit, TypeScript, 434-case unit, ESLint, and optimized build command exited 0. The database suite had already exited 0 with the same canonical assignment migration. No historical migration file or production state was changed.

Final-candidate Chromium smoke exited 0. Six protected routes redirected guests to Login. Login and Registration rendered Arabic RTL with one primary heading and no document overflow at 375 and 1440 px. This is guest smoke evidence. Phase 02.4, authenticated browser journeys, and commercial production remain pending.

## Candidate reporting reconciliation

Production main still reports d916ca9fa9576dc03a4ed866ef1cdedc7420be99 from git ls-remote. Current Hostinger build metadata is unavailable. An authorized Supabase migration-list read again returned a permission denial. Five read-only production GETs returned 200 for Login and 401 for home, Reports, Admin Attendance and Student Assignments, consistent with the observed guest gate. This does not establish authenticated route behavior or deployed revision.

The Phase 02.4 reports UI calls the same RPC for current and equal-duration previous periods. Its domain filter, drill-down, print and 50-row CSV consume the existing daily metric names. The replacement changes only the SQL eligibility of session and attendance facts. It treats remedial ownership separately, preserves Cairo bounds and includes absent marks as unmarked only for authorized completed-session roster rows. A cancelled session can contribute to staff session counts, never to attendance facts. A session is owned by exactly one group or remedial class, as the existing database constraint enforces.

Remedial scope follows existing rules. Owners and Admin/Manager actors with remedial view delegation receive staff aggregates. Teachers use their existing session attendance access. Students and Parents receive only rows authorized by the existing attendance predicate, including preserved historical roster visibility. Customer Service and Support do not gain academic reporting through this migration. Regular course/group filters do not include remedial classes. No direct database read or grant is added to the client.

The installed Supabase CLI returned exit 1 for local status. Docker and Podman are unavailable, and no Auth/Data API listener is present on loopback port 54321. Native PostgreSQL is available and validates SQL but does not provide managed Auth, Storage or Realtime. Authenticated browser acceptance remains 0 of 8 planned role journeys. Current deployment revision, production schema, grants and recovery are still unverified.

The final static run used `node node_modules/typescript/bin/tsc --noEmit --incremental false`, `node --test --test-concurrency=2 --test-reporter=tap tests/unit/*.test.mjs`, and ESLint with `--no-cache`. TypeScript passed, 435 of 435 unit results passed, and ESLint reported 0 errors and 6 warnings. The checkpoint was 434 passed and 20 lint warnings. npm audit reported zero advisories on the unchanged lockfile during this continuation.

Final optimized build exited 0. Loopback Chromium guest verification exited 0 with six protected-route redirects and four RTL checks across 375 px and 1440 px. It used a temporary test Site Lock path, disabled Supabase connections and allowed only loopback GET requests. No authenticated role journey was counted.

The isolated PostgreSQL 17 reporting fixture ran EXPLAIN ANALYZE before and after the replacement in the same fixture run. The one-day fixture was 4.648 ms before and 5.437 ms after. The 92-day synthetic workload was 19.374 ms before and 20.327 ms after. These are single observations in a shared development environment. They establish an executable regression smoke, with production latency, plans and capacity still unverified.


The final native contract command exited 0. All 14 contract groups passed, including the strengthened cancelled-mark and suspended-learner assertions. The runner validated package-copy hashes, preflight and migration-specific postflight across the assignment and reporting fixtures, then stopped the disposable server. Production ledger and production-only extensions were outside these fixtures.

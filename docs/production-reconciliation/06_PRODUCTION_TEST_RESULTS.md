# Production and local test results

| Check | Result |
| --- | --- |
| Production service OpenAPI | HTTP 200, 62 described paths |
| Production publishable OpenAPI | HTTP 401 |
| Production SQL through connector | Permission denied |
| Production linked migration history | Postgres connection terminated |
| Production linked Management API SQL | HTTP 500, failed to check user auth status |
| Production physical backup listing | No listed backups, PITR disabled |
| Local ESLint | Passed |
| Local TypeScript | Passed |
| Local unit suite | 312 passed, 0 failed |

Production authenticated persistence, role tests and browser verification did not run. A fresh build and broad browser suite were not run for this reconciliation. No production test records were created.

## Native pooler follow-up and frontend verification

| Check | Result |
| --- | --- |
| PostgreSQL session pooler 5432 | Timed out before authentication across all three resolved IPv4 addresses |
| Production Storage bucket listing | Succeeded, zero visible buckets |
| Native PostgreSQL 17.11 synthetic archive and restore | Passed, four schema markers and role grant restored |
| ESLint and TypeScript | Passed |
| Unit suite | 313 passed, including the missing frozen roster regression |
| Production-mode build with scrubbed test configuration | Passed |
| Chromium, Firefox and WebKit preview suite | 72 passed, 15 failed in existing site-lock tests |
| Alternate homepage smoke | Passed in all three browser engines |

Production restore testing and database integration remain blocked. The preview failures repeat prior categories involving a catalog-dependent assertion, throttle state shared across projects and WebKit request timeouts.

## Site Lock and lesson-completion follow-up

- Preview browser suite passed 87 of 87 tests, 29 per engine. All prior Site Lock failures passed with fresh per-browser lock stores, loopback HTTPS, and the SameSite attribute checked on the response header.
- ESLint, TypeScript, the production-mode test build, and 315 unit tests passed.
- Isolated PostgreSQL accepted the lesson completion migration and verified persistence, uniqueness, enrollment scope and inactive learner denial.
- The tracked attendance RPC passed an isolated authenticated-role check for a frozen roster write, status transition, idempotence, event persistence and rejection outside the roster. Production read-only metadata independently confirmed the deployed RPC and no missing roster entries.
- The live Supabase QA gate remained blocked before execution. No production writes or migrations ran.

## Ledger reconciliation and role-scoped progress checkpoint

- The complete preview gate passed: ESLint, TypeScript, 316 of 316 unit tests, the production-mode test build, and 87 of 87 browser tests.
- Isolated PostgreSQL verified the completion migration and summary RPC using synthetic claims. Coverage included accurate totals, linked and unrelated parents, inactive learners, course teachers, group teachers, wrong roles, anonymous denial, and enrollment revocation with retained history.
- Both production owner and customer service read-only contracts passed. No production repair or migration ran.
- Live Supabase QA stopped before execution because the approved disposable environment was unavailable. Production authenticated browser acceptance remains pending.

## Authorized production release

The production-configured Next.js build passed. On production PostgreSQL, rollback-only assertions under the authenticated database role used controlled JWT claim fixtures for student, parent, teacher, admin, and owner. They verified enrollment review, lesson completion read-after-write, parent and teacher rollups, teacher attendance read-after-write, and cross-role isolation. Post-rollback readback verified zero synthetic users, zero new completion or attendance rows, and the original enrollment count. These checks did not use real Supabase Auth sign-ins. The last full preview gate passed 316 unit and 87 browser tests.

Hostinger build 01a22020-0ae5-72fb-9738-16ebf73bf5e2 completed. Post-deploy smoke passed login and framework assets, as well as no-store 401 responses on existing locked routes.

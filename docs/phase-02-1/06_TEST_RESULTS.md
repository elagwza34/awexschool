# Verification results

| Check | Evidence |
| --- | --- |
| TypeScript and ESLint | TypeScript passed. The final inbox changes were checked with ESLint. |
| Unit suite | 320 passed with `node --test --test-concurrency=2 tests/unit/*.test.mjs`. |
| Production-mode build and preview browsers | The production-mode build passed with test configuration. Chromium, Firefox, and WebKit passed 30 checks each. |
| Isolated PostgreSQL authorization | The database test passed against the messaging migration on PostgreSQL 17. It covered all eight roles, forbidden private and group access, guardian revocation, direct-write denial, concurrent retries and rate limiting, ticket scoping, announcements, and persistent event notifications. |
| Real Supabase Realtime and Chromium | GitHub Actions applied both migrations on a disposable Supabase stack and passed real private WebSocket subscription, cross-user subscription denial, browser message delivery, reload, revocation, authenticated support intake, and notification isolation. [Workflow run](https://github.com/elagwza34/awexschool/actions/runs/46146279942) |
| Production migration checks | Both versions were recorded, and pre-existing row counts matched inside the transaction. Readback verified notification RLS, the private Realtime policy, denial of direct message inserts, and a successful production reminder job run. |

The initial Windows unit run hit two existing Site Lock timeout tests while the build was running. Both passed in the complete bounded-concurrency rerun.

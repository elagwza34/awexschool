# Test results

The final Windows unit run passed all 324 tests, including both 30-second Site Lock contention subtests. The earlier batched-fixture run passed the targeted suite but timed out in the full suite. The final change separated the fixture setup budget from the contention deadline and retained every assertion.

Analytics browser, database, export, performance and production acceptance tests remain pending.

The new guest browser assertion exposed a route allowlist omission. The report route is now included in the live-route, authenticated-portal, and safe-login-return allowlists. Local database tests also cover attendance, group-filter isolation, support timing, and exact net collections. The isolated 10,000-case benchmark is recorded in the performance report.

Final local rerun after the route fix passed TypeScript, ESLint, all 327 unit tests, the production-mode preview build, and all 90 preview browser tests. Chromium, Firefox, and WebKit each passed 30 tests including the /reports guest redirect.

# Regression results

Source candidate: 00eae48. Expanded regression tests are in 9118919. Full repository ESLint, TypeScript and the production-mode Next.js build with the isolated test configuration passed.

| Suite | Result |
|---|---|
| Unit | 355 passed, 0 failed |
| Configured preview | 96 passed, 32 per Chromium, Firefox and WebKit |
| Dedicated chat browser | 18 passed, six per engine |
| Current isolated financial, Realtime and authenticated role integration | Blocked. No local Supabase Auth/REST or database listeners. The Supabase CLI reports that Docker and Podman are unavailable. |
| Fresh authenticated performance and accessibility | Open. Guest access and chat denial are covered by the current preview passes. |

One diagnostic attempt ran all three preview engines in a single server process and returned 104 passing and 10 failing cases. The failures were confined to repeated Site Lock throttling checks across engines sharing the same persistent state. The repository's per-engine preview runner passed all 96 independently with no application or security changes to the test setup.

The broad Playwright diagnostic at 7860128 discovered 191 cases. It stopped at the three-failure threshold after legacy Admin tests timed out at 375px, 768px and 1440px. Those tests enter as guests and wait for the old horizontal navigation; the application correctly presents the login gate. The remaining 188 cases were unexecuted. Existing assertions and authorization safeguards were preserved.

## Dashboard integration follow-up

The production-mode preview build passed. After serializing resource-heavy verification, repository ESLint and TypeScript passed and the full unit suite returned 361 passing tests, zero failures.

The broad diagnostic using the repository case timeout stopped at its four-minute run limit. It reached 13 passes and 21 failures, leaving 157 unexecuted. A second diagnostic covered the non-Site Lock cases with an explicit 12-second test limit. It discovered 179 cases, with 48 passing, 121 failing, three guarded local-Supabase cases skipped and seven did not run. This diagnostic exposed old guest-accessible fixture expectations and local resource exhaustion, including browser/context startup errors. It is not a release gate pass.

The serial recheck passed all 96 official preview cases, including Site Lock, and 30 targeted cases across Chromium, Firefox and WebKit. Targeted totals are 18 chat cases and 12 Admin guest cases, including schedule login-gate axe checks. Pass counts are from the individual serial runs after the resource failures.

Of the seven diagnostic cases that did not run, three preview route cases passed in the official serial run. The four remaining legacy permission cases were run separately with the diagnostic timeout and each timed out waiting for preview controls. The three guarded local Supabase cases remain blocked. No authenticated dashboard acceptance or before-and-after screenshots are recorded for this revision.

## Release regression follow-up

The rebuilt isolated production preview, full ESLint, TypeScript and 362 unit tests passed. Browser results were 96 supported preview cases, 18 dedicated chat cases across Chromium, Firefox and WebKit, and 16 independently selected Chromium cases. See the [121-case reconciliation](23_REGRESSION_FAILURE_RECONCILIATION.md) for first-cause classification and serial rerun evidence.

The complete authenticated and broad release suites remain open. The guarded runner refused to start without an approved disposable Supabase stack. No populated dashboard screenshot or database persistence result was recorded in this follow-up.

## Infrastructure follow-up

The production-mode offline test build passed, and the consolidated preview runner passed 126 cases (42 per Chromium, Firefox and WebKit). The count includes 18 chat and 12 Admin guest cases. The production read-only guest gate passed. The native PostgreSQL runner passed finance, exams and reporting SQL contracts. The Owner read-only probe stopped before browser session loading because its dedicated role state directory was unset. No authenticated role, interactive controls or browser persistence checks are recorded for this follow-up.

## Final authenticated QA follow-up

ESLint and TypeScript passed. The full unit suite passed 365 of 365 tests. The isolated production-mode build succeeded, and Chromium, Firefox and WebKit each passed all 42 preview cases, including the chat and Site Lock cases. The independent finance, exam and reporting PostgreSQL contracts all passed and the temporary database shut down cleanly.

The 79 legacy authentication cases remain unresolved. The production-safe [authenticated checks](25_AUTHENTICATED_PRODUCTION_QA.md) cover dashboard access and selected controls. The guarded legacy mutation runner requires an approved disposable Supabase runtime.

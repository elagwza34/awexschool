# Security test results

Production read-only acceptance passed the guest Site Lock and protected dashboard boundary. Public teacher application and registration returned HTTP 200. Catalog inspection verified the applicant service-only grants, the existing group-chat finance gate, and the private inbox Broadcast policy.

The isolated remedial regression covers an entitled member retaining group thread visibility and a current member without entitlement receiving neither thread visibility nor send permission. Dedicated production role sessions, provider credentials, and an approved test inbox are pending.

The original SQL failed the new PostgreSQL regression. The corrected SQL passed it, together with the finance, exams, reporting, remedial, manual meeting, messaging and teacher intake contracts. Unit tests passed 379 of 379. The production build passed. The production dependency audit reported zero known vulnerabilities. Production read-only Playwright passed 2 of 2, including applicant signup and RTL overflow checks at 375, 768 and 1440 px. It made no submissions.

The Chromium sweep passed 31 tests. Four legacy session/attendance specs timed out waiting for preview-only session controls on authenticated routes, and the maximum-failure cutoff left six cases unrun. A separate browser run passed the three teacher intake specs and six live catalog cases. Two stale auth expectations failed initially and passed after the tests were updated for the existing CTA and fail-closed activation behavior. The public UI suite separately exercised code and resend controls with a local verification session. The permissions preview runner also timed out on missing Owner preview controls and was stopped. These results leave authenticated sessions, attendance and permissions browser journeys open.

## Session and attendance browser failure diagnosis

The four failed cases cover rescheduling, cancellation, guardian attendance scope, and frozen roster behavior. Their error snapshots show the login screen. The specs start at protected teacher or admin routes without an authenticated session, then expect the old preview form and preview role switcher. Three stop at the missing session title input, and the guardian case stops earlier in the protected admin setup. No session or attendance mutation ran.

This is an authentication and fixture mismatch. A longer timeout or selector change cannot supply the required authenticated roles and persisted data. The current teacher route reads assigned sessions, and session writes run through the live admin schedule workflow. The four journeys need separate authorized admin, teacher, student and guardian contexts with a linked group and roster in a disposable fixture. Existing isolated SQL and unit contracts provide lower-level evidence only. The browser failures do not establish a product defect or prove the end-to-end journeys pass.

## Owner-applied migration verification

The production read-only scripts passed for all three migrations. The measured function definitions matched all 17 normalized bodies and the actual group-chat finance predicate is present. Production Chromium passed two read-only guest tests, including 375, 768 and 1440 px. This exercised deployed guest controls, not the local changes or authenticated flows.

Local TypeScript and ESLint passed on retry after resource pressure. All 379 unit tests passed with the single-process runner. The isolated PostgreSQL suite passed, including remedial classes, meeting link authorization, remedial chat membership and the existing finance authorization regression. There is no configured loopback Supabase listener for authenticated Playwright persistence tests. The four earlier browser failures remain open as fixture migrations, with diagnosis above.

The optimized production build passed on retry using the direct Next.js entry point. Unauthenticated production requests to the admin, teacher, student and parent remedial routes, student meeting route, and messages route all returned the configured HTTP 401 Site Lock response.

## Remedial sessions regression

The optimized build, TypeScript, ESLint and 379 unit tests passed. Isolated PostgreSQL passed the ordinary group, remedial sessions, finance and messaging contracts. The remedial contract checks preservation of a seeded group session and attendance row, frozen roster creation, scheduling and cancellation, teacher write denial for schedule management, student and guardian session RLS, a student runtime join and guardian join denial, attendance correction and repeat-write idempotency. Production Playwright passed two read-only guest tests, including 375, 768 and 1440 px. Authenticated Playwright stopped at its local-only environment guard, so the four legacy browser cases remain open.

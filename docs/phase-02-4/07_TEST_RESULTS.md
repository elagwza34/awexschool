# Test results

- TypeScript and ESLint exited successfully.
- The Windows unit suite passed 329/329.
- The production-mode preview build passed. Playwright passed 90/90, 30 in each of Chromium, Firefox, and WebKit.
- Exam, finance, and reporting integration SQL passed on loopback PostgreSQL. Transactional report fixtures covered all eight roles, exact refund arithmetic, guardian and student isolation, exam release revisions and small-cohort privacy, late submission exclusion, subscription renewal and expiry, and dimension filters.
- Unit assertions covered CSV formula and delimiter rejection, exact totals, and rate rounding. The bounded reporting query returned in 19.026 ms against the 10,000-case local fixture.

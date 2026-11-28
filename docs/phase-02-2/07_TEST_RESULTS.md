# Verification evidence

| Check | Observed result |
| --- | --- |
| TypeScript and ESLint | Passed in the isolated checkout. |
| Unit tests | 321 passed. |
| Production-mode build and preview Playwright | Build passed. Chromium, Firefox, and WebKit passed 30 tests each. |
| PostgreSQL 17 | Passed rollback-only fixtures for attempt resume and limits, stale autosave rejection, persisted answers, grading and partial credit, draft isolation, idempotent release, corrections, guardian scope, version immutability, report accuracy, and early answer-key rejection. |
| Real Supabase and Chromium | Passed concurrent starts and submits, authenticated browser autosave and reload, direct answer persistence, outsider denial, deadline expiry, and published scores. [Candidate run](https://github.com/elagwza34/awexschool/actions/runs/46149318006) |
| Production migrations | Both ledger entries present. Existing row counts matched. All 13 academic tables have RLS. Both jobs are active, and a release job execution succeeded. |

The hosted check used the public repository's standard runner and a disposable Supabase stack. The first browser runs identified an ambiguous selector and a reload issue. The successful candidate checks authoritative database persistence and reconciles answers when the browser mounts.

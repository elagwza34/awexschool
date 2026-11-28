# Validation results

- Lockfile install: exit 0, 473 packages.
- TypeScript and ESLint produced no errors in the canonical validation run.
- Unit tests: 327 passed, none failed or skipped.
- Native PostgreSQL: exam, finance, reporting, and messaging SQL checks passed. The messaging re-run used a fresh loopback fixture database after an existing fixture database returned extra recipients.
- Production-mode Next.js compiled and generated routes using the preview test configuration.
- Production ledger and local filenames match for all 37 applied migrations. The local reporting migration is pending. No duplicate local version was found.
- Git object integrity passed. No tracked symbolic links were found.
- Native PostgreSQL on this host lacks pg_cron. The hosted Realtime browser suites require an isolated Supabase stack. Their coverage is separate from the standard Playwright suite.

Playwright preview passed all 90 tests, 30 each in Chromium, Firefox, and WebKit. TypeScript, ESLint, units, and the preview production build returned exit 0.

A second canonical run passed TypeScript, ESLint, 327 unit tests and all 90 Playwright preview cases. The second Playwright run rebuilt the app from the canonical checkout.

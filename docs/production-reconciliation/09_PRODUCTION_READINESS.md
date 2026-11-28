# Production readiness

The current reconciliation is blocked at the production recovery and SQL discovery gates. The deployed schema exposes several interfaces previously believed absent. This evidence does not certify the current working tree for rollout.

- **Verified** Production service API object visibility, backup listing, 312 local unit tests, ESLint and TypeScript.
- **Implemented, runtime unverified** Working-tree attendance and guardian scoping changes.
- **Blocked** Full hosted schema reconciliation, recovery verification, migrations and controlled production workflows.
- **Intentionally disabled** Direct-chat send.
- **Requires business decisions** Paid subscription lifecycle and approved scope for assessments and messaging.

No staging project was created.

## Follow-up

Native PostgreSQL backup and restore tooling passed a synthetic local drill. Production remains blocked on network reachability and verified recovery. Local frontend changes have not been deployed.

## Authorized production release

Hostinger completed production build 01a22020-0ae5-72fb-9738-16ebf73bf5e2 for commit 97d8c03fc7e2cbbbe897e6937472c9fff0832a35 on liveschool.awexen.com. The six ledger repairs and 20261128013202 are present. The production SQL role fixture and the existing-data fingerprint checks passed. Production login and CSS/JS returned 200. Existing global lock responses returned 401 with no-store for homepage, catalog, student/parent/teacher progress, admin and owner.

The release kept the existing site lock enabled. Full UI sign-in acceptance using real Supabase Auth accounts remains pending. The user waived verified recovery for this release.

## Final production readiness on 2026-11-28

Acceptance passed for the approved production scope at commit `b6b0068`. Hostinger completed configuration deployment `01a221f5-fac4-7399-a918-dcff50acf3bf` from the same commit. No application code or migrations changed. The production migration ledger contains 26 entries, and the existing validation baseline is 317 unit tests and 90 Playwright tests.

- Site Lock administration and a scoped unlock and relock passed in real browsers. The global lock remains active.
- Live registration, confirmation email delivery, assigned roles, duplicate and invalid-code handling, and password reset passed.
- Production Turnstile, teacher submission, tracking, approval, rejection, and replay rejection passed. An isolated, rolled-back production check verified the tracking rate limit at the configured threshold.
- Twelve dedicated accounts were disabled and banned. The synthetic course was withdrawn from the public catalog and its group deactivated. Historical QA records were preserved.
- Payment and chat remain intentionally disabled pending approved requirements.

Production recovery is the outstanding operational risk. The user waived verified backup for deployment. Point-in-time recovery remains disabled, and production restore capability has not been verified. See [live acceptance evidence](10_LIVE_ACCEPTANCE_TEST_REPORT.md) and [backup and recovery](07_BACKUP_AND_RECOVERY.md).

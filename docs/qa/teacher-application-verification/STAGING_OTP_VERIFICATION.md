# Teacher application OTP staging verification

**Decision — NO-GO for production.** Reviewed on 4 December 2026 (Africa/Cairo) against `11d53fbc708da5171f8e917882eb94f2bb94b596`. The staging write and live email test were authorized, but the staging database and approved recipient were not identified and no staging sender credentials were available.

## Staging evidence and remaining gates

| Check | Status | Evidence or prerequisite |
| --- | --- | --- |
| Isolated Supabase target | BLOCKED | The CLI project inventory showed LiveSchool production and other projects, without an identified LiveSchool staging project. A read-only branch list for LiveSchool returned no branches. Other projects were not treated as staging. |
| Migration `20261204123000_teacher_application_email_otp.sql` | BLOCKED | No staging database was targeted. The workspace's existing Supabase URL identifies the production project, which is outside this authorization. |
| Resend sender and secrets | BLOCKED | No staging OTP sender settings were present in the inspected environment or local configuration. A verified sender, restricted sending key, and dedicated OTP secret must be available to the staging process through secure configuration. |
| Real OTP mail and redemption | NOT RUN | No approved recipient was available. No email was sent. Live redemption, expired codes, wrong codes, resend cooldown, and prior-code or consumed-code replay remain unverified through live email. |
| Pending application, RLS, duplicates, and quotas | STAGING NOT RUN | Isolated SQL and mocked action tests exercise these controls. No staging admin or anonymous readback was possible. |
| Linked student and parent applications | STAGING NOT RUN | Local action tests cover both roles. An authorized staging student, parent, and administrator session or fixture is needed for end-to-end verification. |

## Staging completion sequence

1. Identify the approved project or branch ref, database connection, application origin, and test mailbox. Confirm the database and API endpoints are distinct from production project `ttldhvtrhsaiqxddcdwa`. Verify the existing intake limiter and its key constraint, the pending uniqueness index, requester and verification columns, application RLS, and the availability of pg_cron before applying the single authorized migration. Use an explicit staging connection. A general migration push could apply unrelated files. [Supabase branch isolation](https://supabase.com/docs/guides/deployment/branching/working-with-branches)
2. Verify that the sender's exact domain is verified in Resend and confirm the configured From address belongs to it. Set `TEACHER_APPLICATION_OTP_SECRET`, `TEACHER_APPLICATION_RESEND_API_KEY`, and `TEACHER_APPLICATION_OTP_FROM` through secure staging configuration. Keep keys, codes, and recipient data out of logs.
3. Prove that a guest draft is absent from pending applications before verification. Redeem a real delivered code, verify a single pending row through an authorized admin session, and confirm no account or teacher role was created. Exercise incorrect and expired codes, resend cooldown and rotation, replay, and duplicates with controlled staging fixtures. Verify durable attempt and issuance limits without consuming a production allowance.
4. Repeat the same workflow as a staging student and parent and confirm correct requester linkage. Check that a guest and a different requester cannot read or mutate the resulting pending rows.

## Exact-commit local regression results

TypeScript, ESLint, the production Next.js build, all 369 unit tests, and the disposable PostgreSQL contracts passed. Three Chromium cases passed for the guest application and OTP screen at 375, 768, and 1440 px. Four offline browser regressions passed for protected route redirects, missing intake configuration, existing tracking, and navigation.

The local database contract verified pending-only finalization, stored requester linkage, CAPTCHA-independent issuance, wrong-code limits, expiry, resend cooldown and rotation, single-use redemption, duplicate handling, and global and per-email budgets. Local mail-provider tests used mocks. No staging integration result is inferred from these checks.

## Production deployment and rollback

The production gate requires the staging evidence above and separate owner authorization for the production migration and application deployment. Match the production baseline, prerequisites, and exact candidate SHA before touching `main`, which Hostinger auto-deploys. Apply only the new migration once authorized. Keep the earlier manually applied migration and its ledger discrepancy out of this change. After configuring the approved production sender and OTP secrets, build the exact candidate, verify the deployed SHA, and run the separately authorized smoke check.

If application rollback is needed, restore the last completed prior Hostinger build or revert the application release range. Keep pending records and the additive migration in place. The existing signed-in application path resumes on the prior live build, and the cleanup job lets abandoned OTP drafts expire. See the [OTP release plan](EMAIL_OTP_RELEASE_READINESS.md).

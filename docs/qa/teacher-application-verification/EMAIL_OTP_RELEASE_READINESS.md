# Teacher application email OTP release

**Production decision — NO-GO.** The new database migration and a verified production email sender are required before deployment. Production configuration and authenticated admin readback remain unverified for the OTP candidate.

## Flow and security

Guests enter a contact email. Signed-in students and parents keep the confirmed email and requester linkage from their Supabase session. Both receive an application-specific code. The flow checks the current linked session again at verification. It creates no Supabase Auth account, login session, teacher profile, or role. It provides a tracking reference after successful submission. The existing separate tracking flow still uses its existing verification.

Supabase Auth's OTP endpoint implements authentication, so guest intake uses the existing Supabase server client and a private database draft with a dedicated transactional email sender. The browser holds an HTTP-only, host-scoped, same-site challenge identifier. The six-digit code is generated with a cryptographic random source and stored only as a server-keyed HMAC bound to that challenge. The action ignores posted email, challenge identifiers, and verification flags at completion. [Supabase Auth email OTP](https://supabase.com/docs/reference/javascript/auth-signinwithotp)

The database locks the draft for OTP verification, revalidates linked account identity, and atomically consumes the draft and inserts the pending application. The existing pending email-and-subject unique index prevents duplicates. A verified duplicate consumes the challenge without creating another application. Existing application RLS and admin review remain in place.

| Control | Limit |
| --- | --- |
| Code lifetime | 10 minutes, bounded by draft expiry |
| Draft lifetime | 20 minutes, with a five-minute cleanup schedule |
| Guesses | 5 total per draft, including across resends |
| Resend | At least 60 seconds between sends, at most 3 per draft |
| Email budget | At most 3 sends per normalized email per 24-hour window |
| Global budget | At most 20 reservations per hourly window and 80 per 24-hour window, independent of email changes |

Denied reservations roll back their counters. Delivery failures after an approved reservation consume that send slot and permit a later retry under the same rules. A resend replaces the current code. The app doesn't look up guest email addresses in Auth during issuance. No quota or OTP decision depends on request IP or forwarding headers. The global limit bounds mail use and can temporarily deny legitimate requests if exhausted.

## Migration and configuration

New migration [20261204123000_teacher_application_email_otp.sql](../../../supabase/migrations/20261204123000_teacher_application_email_otp.sql) creates the private draft table, two service-only RPCs, and a pg_cron expiry job. The existing migration files and application RLS policies stay as recorded. The OTP functions depend on the existing intake limiter, its compatible subject-key constraint, the pending uniqueness index, and the existing account tables and role helper.

| Server setting | Production requirement |
| --- | --- |
| `TEACHER_APPLICATION_OTP_SECRET` | Dedicated high-entropy value, at least 32 characters. Keep stable across instances. Rotation invalidates outstanding codes. |
| `TEACHER_APPLICATION_RESEND_API_KEY` | Send-only Resend key restricted to the verified sending domain where supported. |
| `TEACHER_APPLICATION_OTP_FROM` | Verified sender address on the configured domain. |
| Existing Supabase URL and keys | Match the target project, with the secret key server-side. |
| Existing Turnstile settings | Keep for the separate tracking flow and potential rollback. |

Resend uses HTTPS from the server. Confirm sender-domain verification and provider limits before enabling the feature. Keep the OTP secret, provider key, and verification codes out of logs. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)

## Deployment and rollback

1. Reconfirm the candidate Git SHA, deployed `main` tip, database prerequisites, and that pg_cron can run the private cleanup job. Audit the manually applied predecessor by object definition and ledger. Keep the existing ledger discrepancy untouched during this process.
2. Obtain explicit approval for the **new OTP migration** separately from deployment. Verify it first in an isolated or staging database and read back the service-only grants, draft cleanup job, and production application RLS. Never rerun the manually applied predecessor.
3. Configure a verified sender and the three OTP variables in staging. Use an approved test mailbox to verify issuance, resend, expiry, and a single pending application, followed by authorized admin readback. Confirm the tracked requester for a linked applicant and review delivery failure and quota monitoring.
4. Obtain explicit production deployment authorization before updating `main`. Hostinger auto-deploys it. Confirm the exact built SHA and verify the public OTP form and the approved production smoke flow.
5. If rollback is needed, restore the prior live Hostinger build or revert the entire release range onto the prior live source. The original live commit was `0f37a5f5984630ef8757462cb397a9a9fc8369f1`. Keep existing applications, the OTP migration, and cleanup in place. In-flight drafts can expire safely. The old live application resumes its existing signed-in CAPTCHA submission flow.

## Local verification

TypeScript, ESLint, the production Next.js build, and all 369 unit tests passed. Seven Chromium cases passed. They covered guest intake and the code-only screen at 375, 768, and 1440 px, the missing-challenge restart path, unconfigured intake, existing tracking, and protected route redirects. The browser suite used a loopback catalog fixture and an injected test cookie. The email provider was mocked in unit tests.

The isolated PostgreSQL contract passed role isolation, linked student verification, draft-only issuance, resend rotation, cooldowns, guess exhaustion, expiration, single use, verified duplicates, per-email and global budgets, and denial without allocating per-email state. The fixture confirmed the cleanup schedule was installed and that no Auth account or teacher role was created. No real email was sent.

## Files

- Application route and actions under `src/app/(public)/teachers/apply` and `src/features/teachers`, with a dedicated server-only OTP and delivery module.
- OTP migration in `supabase/migrations` and local environment examples in `.env.example`.
- Browser fixtures and configuration in `playwright.config.ts`, `playwright.teacher-guest.config.ts`, and `tests/teacher-guest-preview.spec.ts`.
- Database harness and fixtures in `scripts/test-native-contracts.ps1` and `tests/database`, plus focused test changes under `tests/unit`.

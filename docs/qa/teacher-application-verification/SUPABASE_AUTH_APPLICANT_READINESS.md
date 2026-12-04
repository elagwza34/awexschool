# Teacher applicant onboarding with Supabase Auth

This records the earlier Turnstile-based candidate. The [final CAPTCHA-free readiness report](FINAL_AUTH_APPLICANT_READINESS.md) supersedes it.

**Production decision — NO-GO pending live confirmation and release approval.** This replaces the unreleased teacher-specific OTP candidate. The separate OTP migration, private OTP module, Resend settings, and OTP-only tests were removed from the release branch. Version `20261204123000` must stay unapplied.

## Flow and preserved behavior

Guests start at `/teachers/apply` and can create a roleless applicant account. They use the existing Supabase Auth signup, SMTP, confirmation link, and PKCE callback. If their normal signup message contains a code, they can use the existing registration verification screen. Both paths return the applicant to the application route. Existing student and parent registration keeps its Auth request, role assignment, and default confirmation destination. Existing linked student and parent teacher applications keep the existing submission RPC.

The server checks that Auth email confirmation is enabled, verifies the existing CAPTCHA, and obtains a single-use signup admission bound to the normalized email before calling Auth. This admission is generated server-side and consumed by the profile trigger. It is not a user-entered code and no new email sender is involved. Signup sends use durable per-email cooldown and daily limits and global hourly and daily limits. Applicant signup and submission do not rely on client forwarding headers. Turnstile remains for signup, application submission, and the existing separate tracking flow.

A confirmed roleless applicant is recognized through a narrow session RPC even when existing profile RLS hides the row. Only the server submission RPC can accept this account, using its verified Auth email. The existing pending duplicate index and submission budgets apply. The pending row grants no role. An administrator must accept the application before explicitly activating the existing account as a teacher. Activation is transactional and preserves the applicant's password and Auth account. Existing applications keep their existing visibility and review paths.

## Database and production checks

The replacement migration is [20261204124500_teacher_applicant_auth.sql](../../../supabase/migrations/20261204124500_teacher_applicant_auth.sql). It adds private applicant state, extends the existing signup trigger for the admitted applicant type, and installs narrowly granted identity, submission, and activation RPCs. It does not edit existing RLS policies or backfill existing users, applications, or roles. It requires the existing guest submission RPC, the intake limiter, and the active-role helper. Do not reapply the earlier manually installed guest submission migration.

Read-only production Auth settings returned email enabled, signup enabled, and auto-confirmation disabled. The production profile trigger is enabled and matches the repository baseline after whitespace normalization. The canceled OTP migration has no production ledger entry or draft table. These checks do not verify SMTP delivery, the confirmation template, code redemption, configured Auth throttles, or real Turnstile validation. No email was sent and production was not changed. [Supabase Auth signup](https://supabase.com/docs/reference/javascript/auth-signup) · [Confirmation templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Release and rollback

1. Obtain approval to verify the replacement migration on a designated non-production environment or run a separately approved controlled production pilot. Confirm the previous trigger body, prior guest RPC, and RLS before applying only the new migration.
2. Verify existing SMTP delivery, the current confirmation template and callback allowlist, native signup and resend throttles, and Turnstile hostname and action validation. Use an approved inbox. Verify that no applicant can submit before Auth confirmation, that a pending application confers no role, and that explicit admin activation works after acceptance. Repeat existing student and parent confirmation and submission paths.
3. Production migration and deployment require separate approval. Do not push to the auto-deploy branch while these checks are open. Roll back the application to the last live build if needed. Preserve existing applications, roles, and account records. If rolling back the Auth trigger itself is necessary, use a separately approved migration restoring the exact previous trigger body. Keep the private applicant tables and existing roleless accounts for review. Reverting the app alone leaves the applicant trigger branch installed.

## Verification

TypeScript, ESLint, the production build, 372 unit tests, eight targeted Playwright cases, and the isolated PostgreSQL contracts passed. Browser checks covered guest signup at 375, 768, and 1440 px, the verified roleless form with a simulated Auth session and RLS-hidden profile, legacy tracking, and protected route redirects. The database fixture verified signup admission, unchanged student and parent role assignment, no applicant roles before review, confirmed-only pending insertion, duplicate denial, and activation only after admin acceptance. Supabase SMTP delivery and production CAPTCHA were outside the local test boundary.

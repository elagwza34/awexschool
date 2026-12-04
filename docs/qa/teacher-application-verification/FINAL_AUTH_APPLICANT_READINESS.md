# Final Auth teacher application readiness

**Production decision — NO-GO pending live email verification and explicit approval.** The release uses the existing Supabase Auth email confirmation, PKCE callback, and optional native confirmation-code screen. It uses the existing SMTP settings and introduces no email provider, OTP service, or new email secret. No migration, production data change, push, or deployment occurred.

## Behavior and security

- Guests can start applicant signup at `/teachers/apply` without Turnstile or a prior student or parent account. Auth confirms the email through the existing delivery flow. Applicants have a private account marker and no role. The short-lived admission token authorizes the Auth signup transaction; Supabase Auth still performs email confirmation.
- Teacher submission has no Turnstile or request-IP dependency. A verified roleless applicant or an active, email-confirmed student or parent must supply a valid session. The service-only RPC independently checks the database identity and derives the email from Auth. Browser roles cannot execute it. The pending row stores the existing requester for student and parent submissions. Roleless applicants continue to use the reference-and-email tracking flow.
- Signup reserves durable limits **before contacting Auth**. The limits are one reservation per normalized email per minute, three per email per day, and global budgets of 20 per hour and 80 per day. A denied reservation cannot allocate email counter rows or send mail. Auth still enforces its existing confirmation and resend limits. No application decision uses forwarded IP headers. [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- Submission uses five attempts per Auth account per day, the existing five-per-email daily budget, and a fixed 20-per-day cap for each cohort of roleless versus linked accounts. The old limiter uses an `ip:` key namespace for these fixed cohort keys. They are independent of request addresses. Hitting a cohort cap can temporarily block legitimate submissions. The existing unique pending index prevents duplicate applications. Existing application RLS stays unchanged.
- An accepted application does not add a role. An authorized administrator must separately activate the accepted applicant through the existing onboarding UI. The activation RPC checks the administrator, accepted application, and confirmed account before granting the teacher role. Tracking retains `teacher_track` Turnstile verification, and student and parent registration settings stay unchanged.

## SQL Editor migration instructions

The only release migration to run is `supabase/migrations/20261204124500_teacher_applicant_auth.sql` **from the final approved commit**. The earlier `20261204120000` guest migration is an installed prerequisite. The canceled `20261204123000` OTP migration is absent and must stay unapplied.

1. Obtain explicit approval for the exact migration and project. Open **Supabase Dashboard → liveschool → SQL Editor → New query** and verify the project ref is `ttldhvtrhsaiqxddcdwa`. Before changing anything, save the existing `pg_get_functiondef('liveschool_internal.create_account_profile()'::regprocedure)` in the authorized change record for recovery.
2. Run the following preflight as a read-only query. Expect the required routines and pending index, application RLS enabled, and both new state objects and the canceled OTP table absent. Compare the existing Auth trigger and guest RPC body to the reviewed baseline if production has changed since this report.

```sql
begin read only;
select
  to_regprocedure('public.submit_public_teacher_application(text,text,jsonb,text)') as installed_guest_rpc,
  to_regprocedure('liveschool_internal.consume_teacher_intake_limit(text,text,integer,interval)') as limiter,
  to_regprocedure('liveschool_internal.create_account_profile()') as signup_trigger_function,
  to_regclass('public.teacher_applications_one_pending_per_subject') as pending_unique_index,
  to_regclass('liveschool_internal.teacher_applicant_accounts') as applicant_marker,
  to_regprocedure('public.submit_verified_teacher_application(uuid,text,jsonb)') as verified_submit,
  to_regclass('liveschool_internal.teacher_application_otp') as cancelled_otp_table,
  (select relrowsecurity from pg_class where oid = 'public.teacher_applications'::regclass) as application_rls;
commit;
```

3. In a new SQL Editor query, paste and execute the **whole reviewed file once**, including its transaction boundaries. It installs private signup and applicant state, updates the existing Auth trigger for admitted applicants, and adds narrowed RPCs. Existing users and applications are left in place. Do not use a broad migration push. Running SQL in the Editor does not create a CLI migration ledger entry; record the approved execution and leave any ledger reconciliation to a separate decision.
4. Recheck production grants and RLS before authorizing deployment. Expect both client execution flags to be false, the service execution flag true, and all RLS flags true.

```sql
begin read only;
select
  has_function_privilege('anon','public.submit_verified_teacher_application(uuid,text,jsonb)','execute') as anon_submit,
  has_function_privilege('authenticated','public.submit_verified_teacher_application(uuid,text,jsonb)','execute') as authenticated_submit,
  has_function_privilege('service_role','public.submit_verified_teacher_application(uuid,text,jsonb)','execute') as service_submit;
select relname, relrowsecurity from pg_class where oid in (
  'public.teacher_applications'::regclass,
  'liveschool_internal.teacher_applicant_accounts'::regclass,
  'liveschool_internal.teacher_applicant_signups'::regclass
);
commit;
```

Read-only production preflight confirmed that the old guest RPC and Auth profile trigger match their source baselines, the pending unique index and RLS exist, and the replacement and canceled OTP objects are absent. Auth email signup is enabled and auto-confirmation is disabled. Those facts do not confirm mail delivery, template contents, or operational SMTP limits.

## Local verification

TypeScript, ESLint, the production build, 369 unit tests, 12 targeted Chromium tests, and the isolated PostgreSQL contracts passed. Browser coverage included guest signup at 375, 768, and 1440 px, the verified roleless form, preserved Turnstile tracking, existing registration and verification controls, and portal authorization. The PostgreSQL fixture proved that an unconfirmed applicant, student, or parent cannot submit, confirmed applicants create only pending applications, linked requests retain ownership, duplicates are denied, and approval alone grants no role. It also exercised durable signup and submission bounds. Browser Auth and Turnstile fixtures used loopback or mocked services. No live email was delivered.

## Deployment and rollback

Confirm a controlled test inbox and approval for native email delivery. Verify the existing SMTP sender, Auth confirmation template and callback allowlist, and provider throttling without changing them as part of this release. Test signup, verify that attempting submission before confirmation fails, redeem the native confirmation, and verify one pending application with no new role. Confirm explicit administrator activation separately using an approved fixture. Test the existing student/parent route and tracking behavior. No production email or application was created during local verification.

Remote `main` was `0f37a5f5984630ef8757462cb397a9a9fc8369f1`. Hostinger auto-deploys `main`. Confirm the last completed build and merge or fast-forward only the exact reviewed commit after separate authorization. The exact release review is `git diff --full-index --binary 0f37a5f5984630ef8757462cb397a9a9fc8369f1 <approved-candidate-sha>`.

For an approved application rollback, restore the previous completed Hostinger build at `0f37a5f5984630ef8757462cb397a9a9fc8369f1` or revert the release range on a clean authorized checkout. Before pushing a revert, confirm that remote `main` and the checkout are the exact candidate and that the staged tree matches the prior baseline. This rebuilds the prior application without rewriting branch history. Keep all existing accounts, roles, applications, and private applicant state. If the changed Auth trigger itself needs rollback, restore the saved preflight trigger definition in a separately authorized SQL Editor transaction. Application rollback alone leaves the applicant branch of that trigger installed.

For the Git route, use the following locally in the approved rollback window. Set `$Candidate` to the exact deployed SHA from the release record. A conflict or a changed remote tip requires a new rollback review. Push the resulting revert commit to `main` only with rollback authorization.

```powershell
$Baseline = '0f37a5f5984630ef8757462cb397a9a9fc8369f1'
$Candidate = '<exact deployed SHA from the release record>'
git fetch origin main
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne $Candidate -or
    (git rev-parse origin/main) -ne $Candidate -or (git status --porcelain)) {
  throw 'Rollback requires a clean checkout of the exact deployed candidate'
}
git revert --no-commit "$($Baseline)..$($Candidate)"
if ($LASTEXITCODE) { throw 'Rollback conflict. Stop for review.' }
git diff --cached --exit-code $Baseline --
if ($LASTEXITCODE) { throw 'Rollback tree differs from the prior live tree' }
git commit -m "Roll back teacher applicant release"
```

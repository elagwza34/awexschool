# Controlled production rollout for teacher application OTP

**Decision on 4 December 2026 (Africa/Cairo) — HOLD.** The owner selected a controlled production pilot. The sender, approved inbox, and change authorizations are outstanding. This review used read-only production queries and configuration metadata. No migration, history repair, configuration edit, email send, push, or deployment occurred.

## Verified baseline and migration review

- Supabase identifies `liveschool`, ref `ttldhvtrhsaiqxddcdwa`, in `eu-west-1` as healthy. An explicitly targeted read-only connection confirmed the production schema. Hostinger's Supabase variable names are present and values are masked. Verify the deployment's database URL privately before enabling intake.
- The existing guest RPC body matches `20261204120000_public_teacher_applications.sql` after whitespace normalization. The server role can execute it and both client roles are denied. The existing pending uniqueness index, requester and verified-email columns, limiter and constraint, active-role helper, and pg_cron scheduler are present. RLS is enabled on the application and legacy intake tables. This confirms the old migration is functionally present. Its version entry is absent.
- The new OTP migration's Git blob is `57d8eb3915b31c57c98c10f0cfd3688492bcbc17`. Its private table, two RPCs, cleanup job, and ledger entry are absent in production. The transaction creates these objects without altering existing application RLS, updating existing users or roles, or backfilling application data.
- New drafts are private and RLS-enabled. Role grants deny direct draft access to client roles and the service role. Only the server role among API roles can execute the OTP RPCs. Both functions fix their search path. Successful verification locks and consumes the draft atomically with the pending insert. The unique pending index prevents a duplicate. The new foreign-key cascades affect only temporary drafts. The five-minute cron job deletes expired drafts and OTP-prefixed rate counters.
- Quotas are enforced before calling Resend. The code uses normalized email, the challenge, and global database counters. It does not read forwarding headers for OTP issuance. Limits are 60 seconds between sends, three reservations per email per day, 20 globally per hour, and 80 globally per day. Each draft permits three sends and five guesses, with 10-minute codes and a 20-minute draft. Rejected reservations roll back without allocating per-email state. These controls passed isolated contracts. They are not running on the current production build. Global quota exhaustion can temporarily block legitimate users. A provider failure after reservation still spends that slot.
- Hostinger confirms production build `01a23102-6c70-70d4-8aee-f1e0ff453c7b` completed from `main` at `0f37a5f5984630ef8757462cb397a9a9fc8369f1`. Remote `main` still points to that SHA, and auto-deploy is enabled. The reviewed release is exactly `11d53fbc708da5171f8e917882eb94f2bb94b596` on local `release/public-teacher-intake`, two commits ahead of the live baseline. The change set is teacher intake, its test coverage, migration files, and release documentation. The build script is `next build --webpack` and contains no database migration command.
- Local verification for this exact SHA passed the production build, TypeScript, ESLint, 369 unit tests, seven Chromium cases, and the isolated SQL contracts. Email delivery used a mock. See the [OTP release plan](EMAIL_OTP_RELEASE_READINESS.md) and [staging verification report](STAGING_OTP_VERIFICATION.md).

## A. Project owner

- [ ] In Resend, open **Domains** and confirm the status of the exact sending domain or subdomain is **Verified**. Select a From address on that exact domain. In **API Keys**, issue a sending-only key restricted to that verified domain. Store it in the approved secret manager. I found no accessible account configuration or verified sender to confirm in this review. [Verified sending domains](https://resend.com/docs/dashboard/domains/introduction) · [Resend API key permissions](https://resend.com/docs/dashboard/api-keys/introduction)
- [ ] Generate 32 cryptographically random bytes using the approved password manager or secret manager generator and store the 64-character hexadecimal representation directly in the vault as `TEACHER_APPLICATION_OTP_SECRET`. Use a dedicated value across all LiveSchool app instances. Keep the value out of console output, command arguments, repository files, and chat. Rotation invalidates in-flight codes.
- [ ] Choose an approved test inbox and one labeled synthetic application, and authorize up to two OTP emails to that inbox for the expiry and resend sequence. Dedicate an existing authorized administrator session to readback. The pilot changes no existing application or user.
- [ ] Separately approve the exact production migration, the Hostinger configuration and deployment of the exact SHA, and the controlled production test. Confirm the rollback operator can update the auto-deploy branch if needed.

## B. Codex after explicit approval

- [ ] Reconfirm the project ref, current Hostinger build, exact migration blob, and unchanged remote `main`. Use a stable approved production database role that can own the security-definer functions and run the cron job. Run only the approved OTP SQL file with stop-on-error behavior through the explicitly targeted production connection. Avoid a general migration push while the predecessor is absent from the ledger.
- [ ] Read back draft RLS, both RPC execution grants, the prior application policies, and the cleanup job and owner before enabling the app. A direct single-file SQL apply does not register a CLI ledger entry. Record the schema result and keep any migration-history reconciliation under separate approval. Do not rerun the manually applied predecessor.
- [ ] Open **Hostinger hPanel → Websites → liveschool.awexen.com → Website Dashboard → Environment variables**. Add only `TEACHER_APPLICATION_OTP_SECRET`, `TEACHER_APPLICATION_RESEND_API_KEY`, and `TEACHER_APPLICATION_OTP_FROM` from secure configuration. All three names are absent today. Retain existing Supabase variables and the Turnstile variables used by the separate tracking flow and rollback build. Apply changes during the approved window because Hostinger may restart the app. Read back key names only. The connector's environment replacement operation replaces the full set, so use per-key edits in hPanel to preserve other values. [Hostinger environment variable settings](https://www.hostinger.com/support/how-to-edit-or-add-environment-variables-after-deployment/)
- [ ] After the schema and configuration checks pass, fast-forward the reviewed release commit to `main` through the approved repository workflow. The exact update is `0f37a5f5984630ef8757462cb397a9a9fc8369f1` to `11d53fbc708da5171f8e917882eb94f2bb94b596`. This includes `bc976ff` and `11d53fb`. The intermediate CAPTCHA guest build should never be deployed separately. Do not force-push or use a merge method that changes the approved deployment SHA without reapproval. Confirm Hostinger completes a build for the final SHA.

## C. Controlled production verification

1. Open `/teachers/apply` without a session. Confirm the guest form and email-code screen appear. Submit the single synthetic application using the approved inbox. Verify that issuance has not created a pending application. Confirm real delivery and the expected From address privately.
2. During the initial 60 seconds, request one resend to confirm denial without an additional message. Submit one known incorrect code and confirm no application exists. After the first code expires and while the 20-minute draft is valid, confirm it fails, then use the second approved send. Verify the latest valid code and save only the application reference.
3. Confirm one pending row with a verified-email timestamp, no linked requester for the guest, and no teacher user association. Confirm authorized admin visibility and unauthenticated denial using read-only checks filtered to the synthetic reference. Never approve, reject, or delete the application.
4. Confirm a replay fails after successful verification and leaves exactly one row. Use the production index and isolated regression evidence for duplicate prevention and quota exhaustion. Avoid a second application or a volume probe. If mail delivery fails, the draft expires, or the result is ambiguous, stop the pilot and inspect sanitized evidence before retrying. Existing linked student and parent workflows are covered locally; an authenticated production submission would require separately approved test accounts and records.

## D. Rollback

Keep prior build `01a23102-6c70-70d4-8aee-f1e0ff453c7b` available. For an approved emergency rollback, restore that completed build in Hostinger if the account exposes a rollback action. Verify the exact previous SHA and its existing signed-in intake behavior. Reconcile Git afterward so a later auto-deployment cannot restore the failed release unintentionally.

If rollback must run through Git and remote `main` still points exactly to the candidate, use an approved clean checkout with local `main` at the same SHA. The following makes the prior application tree in one revert commit and pushes only after verifying that tree matches the deployed baseline. Reassess if there are intervening commits or a conflict.

```powershell
git fetch origin main
if ($LASTEXITCODE -ne 0) { throw "Fetch failed" }
if ((git rev-parse HEAD) -ne '11d53fbc708da5171f8e917882eb94f2bb94b596' -or
    (git rev-parse origin/main) -ne '11d53fbc708da5171f8e917882eb94f2bb94b596' -or
    (git status --porcelain)) { throw "Rollback requires the clean, exact release checkout" }
git revert --no-commit 11d53fbc708da5171f8e917882eb94f2bb94b596 bc976ffb7b3389e5ae4a4aec443cb79ad85d04a3
if ($LASTEXITCODE -ne 0) { throw "Rollback conflict. Stop for review." }
git diff --cached --exit-code 0f37a5f5984630ef8757462cb397a9a9fc8369f1 --
if ($LASTEXITCODE -ne 0) { throw "Rollback tree differs from the previous production tree" }
git commit -m "Roll back teacher application OTP release"
if ($LASTEXITCODE -ne 0) { throw "Rollback commit failed" }
git push origin HEAD:refs/heads/main
if ($LASTEXITCODE -ne 0) { throw "Rollback push failed" }
```

Verify Hostinger completed the rollback build, the old intake route responds, and existing pending applications remain visible to authorized admins. Leave database migrations, cron cleanup, and production data in place. Abandoned OTP drafts expire. If unintended email sends continue, separately authorize revocation of the dedicated sending key and inspect delivery operations.

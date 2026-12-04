# Public teacher intake deployment preparation

## Root cause and release scope

Hostinger reports completed build `01a23102-6c70-70d4-8aee-f1e0ff453c7b`, from `elagwza34/awexschool` branch `main` at `0f37a5f5984630ef8757462cb397a9a9fc8369f1`. Its `/teachers/apply` route renders HTTP 200 but requires an active student or parent session before it queries the catalog or renders the form. Both remote `main` and the local `ed171bc` checkpoint originally lacked the guest implementation, which was in the working tree.

The local `release/public-teacher-intake` branch starts at the deployed commit. Its candidate renders the existing form for guests when the public catalog and CAPTCHA configuration are available, with a required contact email for unlinked applicants. The server action validates input and verifies Turnstile before invoking `submit_public_teacher_application` through the server-only client. Confirmed active students and parents continue through the linked-account RPC. Teacher accounts, tracking, administrator review, and chat behavior are outside the release change. The already-applied migration is recorded in source for auditability.

## Configuration readback and prerequisites

| Setting | Hostinger readback and required configuration |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | All three names present. Confirm the values belong to project `ttldhvtrhsaiqxddcdwa` through the authorized configuration channel. Keep the secret server-side. |
| `NEXT_PUBLIC_TEACHER_INTAKE_CAPTCHA_SITE_KEY`, `TEACHER_INTAKE_CAPTCHA_SECRET`, `TEACHER_INTAKE_CAPTCHA_HOSTNAMES` | All three names present, values masked. Confirm the key pair belongs to the production Turnstile widget, the widget permits `liveschool.awexen.com`, and the hostname expectation includes that host. Build with the public site key available. Siteverify must accept action `teacher_apply` for guest intake. |
| `TEACHER_INTAKE_CAPTCHA_VERIFY_URL` | Absent. The application defaults to Cloudflare's HTTPS Siteverify endpoint. |
| `LIVESCHOOL_TRUSTED_PROXY_SECRET`, `TEACHER_INTAKE_TRUSTED_PROXY_IPS` | Both absent from Hostinger's visible environment list. Verify the ingress topology before setting them. A trusted ingress must overwrite the forwarded client chain, strip externally supplied proxy-authentication headers, and inject the matching `x-liveschool-proxy-secret` itself. List only the actual trusted proxy hops. Without verified forwarding, the code derives one shared IP bucket from `unknown`, with 20 submission attempts per 24 hours across affected callers. The separate normalized-email limit remains active. |

The production tracking page loaded the Turnstile script in the browser. That observation does not establish successful token issuance or verification for the guest application action. [Cloudflare Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Migration ledger reconciliation

Read-only production SQL confirmed the guest RPC body matches the source after whitespace normalization, the rate-limit constraint accepts email-hash keys, and the pending unique index exists. RLS and guest RPC execution grants also matched the application contract. Production has zero ledger rows for `20261204120000`. Applying the SQL manually changes database objects without inserting the Supabase CLI history entry.

After matching the linked project and verifying the full migration effect, the database owner can separately approve this ledger-only reconciliation with the installed CLI. It records the version and does not execute the migration SQL.

```powershell
supabase migration repair --linked --project-ref ttldhvtrhsaiqxddcdwa --status applied 20261204120000
```

Read back the one version afterward. A repair against the wrong project or an incomplete manual apply could hide missing schema from subsequent tooling. Re-running the migration could fail on the existing function or touch the limiter constraint unnecessarily. Keep the app release free of database migration commands. [Supabase migration history repair](https://supabase.com/docs/guides/deployment/database-migrations)

## Deployment and rollback

1. Keep the candidate local until the owner explicitly approves production deployment. Confirm the release SHA with `git rev-parse release/public-teacher-intake` and review its diff against the currently deployed SHA.
2. Confirm the production Supabase and Turnstile settings through authorized readback. Verify trusted ingress forwarding or obtain an explicit decision on operating with the shared fallback bucket.
3. Recheck the remote `main` tip and Hostinger configuration. Hostinger auto-deploys `main`, so a push or merge into that branch is the deployment trigger. After approval, fast-forward `main` to the reviewed candidate through the normal repository workflow. Do not force-push. Do not run database migrations as part of the build.
4. Verify the new Hostinger build completed for the exact candidate SHA. Open `/teachers/apply` in a clean production browser, confirm the CAPTCHA widget renders, and verify the normal guest flow with one approved synthetic application and authorized admin readback.
5. If the candidate regresses the application, restore the previous completed Hostinger artifact or revert the candidate on `main` through the normal release workflow. Verify the rollback build SHA and public route. Leave the existing database objects and application records in place.

## Local verification commands

```powershell
npm run typecheck
npm run lint
npm test
npm run test:qa:sql
npx playwright test --config=playwright.teacher-guest.config.ts
```

The dedicated Chromium preview uses a production Next.js build, a loopback catalog fixture, and a mocked browser Turnstile adapter at 375, 768, and 1440 px. The isolated PostgreSQL contract exercises privilege boundaries, pending insertion, duplicates, and both rate limits. Neither test creates production records or substitutes for production Siteverify.

TypeScript, ESLint, the production Next.js build, 367 unit tests, and the isolated PostgreSQL contracts passed on the release branch. Chromium passed all three guest viewport cases and four additional offline intake, tracking, and protected-route cases. Local verification used Node.js 24. Hostinger is configured for Node.js 22.

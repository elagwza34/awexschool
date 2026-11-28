# LiveSchool Phase 02 authentication and session review

## Scope and evidence

Read-only review of `D:\Projects-code\liveschool-integration`, branch `release/phase-02-security`, commit `2999d919`. Repository citations below are relative to that root; production citations refer to `D:\Projects-code\liveschool-phase02-backup-20261126\phase02-production-contract.json` unless stated otherwise. No repository files, production state, or credentials were changed or exposed. Relevant whole files and installed Supabase Auth/SSR source were reviewed; 44 targeted unit tests passed, but they do not exercise production session lifecycle.

The 2026-11-26 public settings show email signup enabled, autoconfirm off, and no external providers/passkeys (`phase02-auth-settings.json:34-44`). The SQL snapshot shows 10 confirmed users, 19 active sessions, 23 refresh tokens, four revoked, and no MFA factors (`phase02-production-contract.json:44-60`). These are point-in-time facts, not proof of rotation, reuse detection, expiry, inactivity, or cookie attributes.

## Confirmed defects

### 1. Medium — logout/reset failures are discarded

**Evidence:** `src/features/auth/account-actions.ts:95-100,103-106`; `node_modules/@supabase/auth-js/src/GoTrueClient.ts:4046-4049,4071-4073`.

**Flow/root cause:** Password update can succeed, then global `signOut` can fail; its error is ignored and `/login?message=reset` still reports success. Other devices' refresh tokens may survive. Ordinary logout also redirects while global-signout failure retains the local session.

**Minimal reproduction:** Mock successful `updateUser` plus failed `signOut`; separately use two synthetic sessions and induce an Auth/network failure during logout/reset.

**Expected vs actual:** Reset success must not imply unverified global revocation; ordinary logout must clear the local session. Actual code ignores both outcomes.

**Correction/test:** Inspect signout results; use local fallback for ordinary logout; gate reset-success messaging on confirmed global revocation or explicitly report failure. Add failure-path and two-session tests. Residual access JWTs remain valid until expiry.

### 2. Medium — teacher challenge writes precede abuse limits

**Evidence:** `src/features/teachers/application-actions.ts:41-60,76-93`; production contract `:322-344,3597-3606,4751-4754`.

**Flow/root cause:** A CAPTCHA-valid submission/tracking request first inserts a service-role challenge. Only the subsequent RPC consumes the 5/day submission or 30/hour tracking limit. Rate-limited, invalid-reference, and expired attempts therefore still create persistent rows. Production grants no challenge DELETE and shows no cleanup.

**Minimal reproduction:** With synthetic valid CAPTCHA tokens, exceed each limit and count `teacher_intake_challenges` rows.

**Expected vs actual:** Limits should gate persistent writes or consume atomically with challenge creation. Actual rows continue accumulating despite generic/rate-limited outcomes.

**Correction/test:** Move limit check plus challenge insert/consumption into one security-definer RPC, or add pre-insert limiting and TTL cleanup. Integration-test row counts after rejected requests.

### 3. Low — auth cookies omit `Secure`

**Evidence:** `src/features/auth/supabase-server.ts:19-25`; `src/proxy.ts:181-188`; `node_modules/@supabase/ssr/src/utils/constants.ts:3-10`.

**Flow/root cause:** Neither SSR factory supplies `cookieOptions`, so SDK defaults apply: SameSite=Lax and host-only path, but no `Secure`. Session material can consequently be sent on an HTTP request to the same host if transport/HSTS does not prevent it.

**Minimal reproduction:** Synthetic HTTPS login; inspect `Set-Cookie`, `document.cookie`, and behavior on HTTP.

**Expected vs actual:** Production auth cookies should be Secure. Actual headers omit it.

**Correction/test:** Share explicit cookie options with `secure` enabled in production across server/proxy/browser clients; retain SameSite=Lax and no Domain. Add cookie-flag integration tests. Do **not** simply enable HttpOnly: `src/features/dashboards/chat-workspace.tsx:104-118` uses browser Supabase Storage and requires cookie access.

### 4. Low — owner-created password policy counts characters, not bytes

**Evidence:** `src/features/auth/account-actions.ts:14` versus `:124-125`; compare `src/features/auth/registration.ts:10` and `src/features/teachers/teacher-onboarding-actions.ts:25-27`.

**Flow/root cause:** Registration/reset/onboarding enforce 12-72 UTF-8 bytes; owner `addUser` enforces 12-72 characters. A multibyte password can pass application validation and then fail Auth creation.

**Minimal reproduction:** Submit a synthetic Arabic password of at least 12 characters but over 72 bytes.

**Expected vs actual:** One consistent policy. Actual result is a generic `add-failed` after avoidable validation drift.

**Correction/test:** Reuse `validPassword`; add ASCII and multibyte boundary tests.

### 5. Low — OTP confirmation skips owner bootstrap

**Evidence:** `src/app/register/page.tsx:11,16-22`; `src/features/auth/account-actions.ts:62-68`; `src/app/account/callback/route.ts:18-25`.

**Flow/root cause:** The UI supports code or link confirmation. OTP verification redirects directly to `/account`; only the PKCE callback performs exact-email/autoconfirm-guarded owner assignment. The database trigger otherwise creates a student role (`supabase/migrations/20261124010000_unified_database_reconciliation.sql:653-678`).

**Minimal reproduction:** Register a synthetic account using the configured owner email and confirm by OTP rather than link.

**Expected vs actual:** If OTP is an owner-onboarding path, bootstrap should be idempotent. Actual account remains student and owner functions are unavailable.

**Correction/test:** Centralize guarded post-confirmation bootstrap and test both confirmation paths.

### 6. Medium — sealed migrations do not reproduce production teacher-auth contracts

**Evidence:** Repository unified migration `:830-882,1516-1536`; production contract `:170-183,265-278,322-344`; application calls `src/features/teachers/teacher-onboarding-actions.ts:56-58` and `application-actions.ts:60-62,93`.

**Flow/root cause:** The repository has an old four-argument, service-role-only onboarding RPC and lacks current intake/tracking RPCs and challenge tables. Production has a three-argument authenticated RPC with active admin/owner, target-role, confirmed-email, catalog, and application checks.

**Minimal reproduction:** Apply sealed migrations to a clean database, then exercise teacher intake/onboarding.

**Expected vs actual:** Canonical migrations should match deployed contracts. Actual clean deployments fail or diverge; reapplying stale SQL could regress production controls.

**Correction/test:** Add a reviewed incremental migration mirroring production plus schema-contract tests. Do not reapply stale SQL to production.

## Inferred risks, not proven defects

- No MFA/passkeys means owner/admin accounts are password-only. Privileged-account MFA or compensating controls are warranted, but no exploit was demonstrated.
- Auth cookies are JavaScript-readable (`httpOnly:false`) because browser Supabase Storage is used (`src/lib/supabase.ts:15-18`; `chat-workspace.tsx:104-118`). XSS could steal session material. Move authenticated uploads server-side before making cookies HttpOnly.
- Session/token counts do not establish refresh rotation, reuse detection, JWT/refresh/inactivity/absolute lifetimes, password-strength policy, lockout, or Auth rate limits; supplied settings omit them.
- Callback/proxy can fall back to request origin when configured origin is absent (`src/app/account/callback/route.ts:6`; `src/proxy.ts:218`). Trusted-host enforcement must be verified before calling this an open redirect.

## Already-correct behavior

- Self-registration is server-restricted to student/parent with explicit metadata; client role selection cannot grant privileged roles.
- `getAccount()` requires verified email, active profile, and successful role queries (`src/features/auth/supabase-server.ts:37-49`); teacher-session checks are equivalent. Proxy verifies `getUser()` and fails closed on role-query errors (`src/proxy.ts:191-199`).
- Login/signup/reset responses are generic; reset requests do not disclose account existence. Return paths use a strict internal allowlist (`src/features/auth/auth-redirect.ts:1-36`).
- Teacher CAPTCHA fails closed, validates action/hostname, binds trusted proxy IP, and uses expiring actor/application/email-bound challenges (`src/features/teachers/teacher-intake-security.ts:15-28,52-103,106-137`). Production teacher RPCs enforce active roles and confirmed email.
- Owner administration is service-role guarded, blocks owner-email creation/deletion, and uses exact-email bootstrap. Global signout is the correct reset default when it succeeds.

## Controlled synthetic production verification required

Use disposable, approved accounts only: verify unconfirmed/inactive denial; owner link-versus-OTP bootstrap; password policy; enumeration, signup/login/reset throttling and lockout. Inspect real HTTPS cookie flags, callback persistence and refreshed-cookie propagation. Across two sessions, measure access-JWT expiry, refresh rotation, revoked-token reuse, local/global logout, reset revocation, inactivity and absolute expiry. Verify CAPTCHA site key/secret/action/hostname, trusted-proxy configuration, challenge cleanup, trusted-host handling, and privileged MFA policy. None of these production mutations were performed in this review.

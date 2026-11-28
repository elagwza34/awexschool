# Phase 02 containment and abuse review

**Scope.** Read-only review of `D:\Projects-code\liveschool-integration` (`I`) and `D:\Projects-code\liveschool-phase02-backup-20261126\phase02-production-contract.json` (`C`). No build, tests, production probes, credential inspection, or repository changes were performed. The supplied Hostinger baseline—release `2999d91.tar.gz` from build `01a21907`, unchanged masked keys, SSL/HTTPS redirect, homepage 401, zero Storage buckets—is not independently verified here. Public lock and fail-closed CAPTCHA remain required; nothing below proposes enabling chat, attachments, paid services, or disabled features.

## Verified containment

- **Chat/attachments remain disabled.** Fixture-only `LiveChat` passes `readOnly` (`I\src\features\dashboards\live-chat.tsx:13-59`); the server action exits before Auth/DB access (`I\src\features\dashboards\chat-safety.ts:10-12`; `I\src\features\dashboards\live-chat-actions.ts:11`). The attachment API is a hard 404 (`I\src\app\api\chat-attachment\route.ts:1-2`). The 15 MiB attachment check is client-only (`I\src\features\chat\attachment.tsx:6-22`) but unreachable in the current read-only UI; stored files resolve through the 404 API. Group chat is local preview state only. Production has zero chat rows, no buckets, SELECT-only chat grants, and no direct-chat RPCs (`C:70-355,2958-2960,3004,4244-4274`). The dormant Storage upload at `I\src\features\dashboards\chat-workspace.tsx:99-118` is unreachable while every call site is read-only; it is latent defense-in-depth debt, not a live write path.
- **CAPTCHA fails closed.** Missing configuration, malformed/replayed tokens, provider errors, wrong action, and configured hostname mismatch are rejected (`I\src\features\teachers\teacher-intake-security.ts:15-28,75-103`). Challenges expire after ten minutes and bind purpose, actor, reference, normalized email hash, and IP hash (`:106-137`); production grants restrict the challenge table to service-role INSERT/SELECT (`C:4745-4754`). Submission requires a confirmed active student/parent identity (`I\src\features\teachers\application-actions.ts:16-20`).
- **Cookies/profiles.** Supabase SSR controls Auth cookie options (`I\src\features\auth\supabase-server.ts:15-25`); lock cookies are Secure, HttpOnly, SameSite=Lax (`I\src\proxy.ts:102-110`). No public-profile leak was confirmed: the active-teacher RLS policy exists, but anon/authenticated SELECT is denied by production grants (`C:654-658,4772-4786`). Public profile pages may consequently be unavailable; that is preferable to broadening access without a product decision.

## Findings

### 1. Failed tracking guesses bypass throttling and accumulate challenges — Medium, observed

**Evidence/root:** The action inserts a challenge before invoking the RPC (`I\src\features\teachers\application-actions.ts:76-94`). `track_teacher_application` checks the challenge, locks/loads the application, checks actor/email, and only then consumes user/IP limits (`C:341`, `functions[name=track_teacher_application].definition`). No cleanup function/trigger is cataloged (`C:70-355,2948-3002`; `I\06_PHASE_01_7_MIGRATION.sql:329-347`); external scheduled cleanup is unverified. Without trusted-proxy configuration, anonymous clients share the `unknown` IP hash (`I\src\features\teachers\teacher-intake-security.ts:52-72,128`), so deployment proxy configuration must be verified.

**Bounded reproduction:** In an isolated DB with CAPTCHA provider test mode, make 31 valid-CAPTCHA wrong-email attempts for one existing reference from one IP. **Expected:** attempts are capped at 30 and failed challenges are bounded. **Actual:** every attempt returns the generic missing result, 31 unconsumed challenge rows remain, and rate-limit counters do not increase.

**Correction/test:** Consume the attempt immediately after challenge validation, before application authorization; expire/delete terminal challenges. Test the 31st attempt, counter values, replay behavior, and retention. Keep CAPTCHA fail-closed.

### 2. Tracking reveals whether a reference exists — Low, observed

**Evidence/root:** Challenge insertion binds `application_id` through a foreign key (`I\06_PHASE_01_7_MIGRATION.sql:334`). A nonexistent UUID fails insertion and returns `trackingUnavailable`; an existing UUID with wrong email/actor reaches the RPC and returns `trackingMissing` (`I\src\features\teachers\application-actions.ts:13-14,90-94`).

**Bounded reproduction:** Submit one existing and one nonexistent well-formed UUID, each with valid test CAPTCHA and wrong email. **Expected:** identical generic failure. **Actual:** “tracking unavailable” versus “request/reference incorrect,” an existence oracle.

**Correction/test:** Normalize all pre-authorization/insertion failures to the same generic response and never surface DB/provider details. Add a two-reference regression test.

### 3. Lock-code verification is unthrottled — Medium, observed

**Evidence/root:** Visitor and owner-code POSTs verify immediately, with no counter, delay, lockout, or 429 (`I\src\proxy.ts:120-130,254-259`). Visitor verification performs scrypt for every correctly sized guess (`I\src\lib\site-access.ts:86-92`).

**Bounded reproduction:** Against an isolated lock, send 20 wrong 16-character codes. **Expected:** per-IP/scope backoff and eventual 429. **Actual:** every request returns 403 and performs scrypt, enabling password guessing and CPU/memory pressure.

**Correction/test:** Add persistent per-IP-plus-scope throttling for visitor and owner verification, plus a global concurrency cap. Test 429, window expiry, correct-code recovery, and distributed attempts; do not weaken the lock.

### 4. Advertised path locks are ignored on exempt routes — Medium, observed

**Evidence/root:** `/login`, `/register`, `/account`, `/account/callback`, `/reset-password`, `/teachers/apply`, `/teachers/track`, and `/dashboards` return before lock lookup (`I\src\proxy.ts:223-232`). The admin parser nevertheless accepts these scopes (`I\src\lib\site-access.ts:73-80`). Global locks are also bypassed there. Otherwise, global locks take precedence over path locks (`I\src\lib\site-access.ts:109-113`), and a path lock suppresses the authenticated global-lock bypass (`I\src\proxy.ts:239-251`).

**Bounded reproduction:** Save a path lock for `/teachers/apply` or `/login`, then request it without a lock cookie. **Expected:** 401 lock screen. **Actual:** the route renders normally despite “saved” confirmation.

**Correction/test:** Either reject unenforceable scopes in administration or evaluate path locks before exemptions, with explicit documented global-lock exceptions. Test every exempt route, global/path precedence, and authenticated bypass.

### 5. Lost local lock state fails open — High, inferred

**Evidence/root:** Locks default to `~/.awexschool-site-locks`; only `ENOENT` is treated as “no lock,” while other read errors fail closed (`I\src\lib\site-access.ts:55-57,95-112`). Writes are atomic and permission-restricted (`:129-140`), but durability across Hostinger releases/instances is unverified.

**Bounded reproduction:** With a temporary store, save `*`, confirm 401, restart with an empty store, and request `/`. **Expected:** lock persists or startup fails closed. **Actual:** missing state is indistinguishable from no configured lock, so the site opens.

**Correction/test:** Use a durable shared store, back it up, and assert homepage 401 after deploy/restart. If a global lock is configured but its state is missing, fail closed. Multi-instance deployment must share one authoritative store.

### 6. Normal responses lack an application-wide header policy — Low, observed in code; production inferred

**Evidence/root:** Only lock-screen responses explicitly define CSP, referrer, nosniff, and noindex (`I\src\proxy.ts:26-33`); normal responses set cache headers only (`:173-175`). `next.config.ts` defines no global security headers (`I\next.config.ts:3-13`). Hostinger edge additions are unknown.

**Bounded reproduction:** Inspect a normal local page response and the deployed response separately. **Expected:** documented CSP/frame/referrer/HSTS baseline. **Actual:** the application relies on framework/edge behavior outside the lock screen.

**Correction/test:** Centralize headers after checking framework and edge defaults; add a tested CSP/frame policy rather than copying the restrictive lock-screen CSP blindly.

### 7. Proxy body buffering defaults to 10 MB — Low, inferred

**Evidence/root:** Next automatically buffers proxy request bodies up to 10 MB; oversized bodies continue with partial data rather than failing (`I\node_modules\next\dist\docs\01-app\03-api-reference\05-config\01-next-config-js\proxyClientMaxBodySize.md:7-9,71-76`). No override exists (`I\next.config.ts:3-13`). Server Actions separately default to 1 MB (`I\node_modules\next\dist\docs\01-app\03-api-reference\05-config\01-next-config-js\serverActions.md:59-77`).

**Bounded reproduction:** Send one oversized request to an isolated proxied route. **Expected:** a small bounded buffer and explicit rejection. **Actual:** up to 10 MB may be buffered per concurrent request and processing continues with truncated input.

**Correction/test:** Set a smaller `proxyClientMaxBodySize`, enforce an edge/request-stream limit returning 413, and verify normal Server Actions and 2 KB lock forms still work. Do not raise upload limits.

### 8. Default chat E2E expectations contradict containment — Low, observed

**Evidence/root:** `tests\chat.spec.ts` expects a writable composer and preview send (`I\tests\chat.spec.ts:24-29,48-51,116-137`), while current chat is read-only (`I\src\features\dashboards\live-chat.tsx:59`; `I\src\features\dashboards\chat-workspace.tsx:506-509`). Default Playwright includes it (`I\playwright.config.ts:6-8`).

**Bounded reproduction:** Run only that spec in isolated QA. **Expected:** containment assertions pass. **Actual (by inspection):** it waits for/fills an absent textarea, weakening the default regression gate.

**Correction/test:** Replace writable-preview assertions with no textarea/file input, no Storage/RPC requests, and read-only messaging; retain separate local-only group-preview tests.

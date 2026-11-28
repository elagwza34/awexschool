# LiveSchool production acceptance test report

Target: https://liveschool.awexen.com. Deployed checkpoint: `97d8c03`. Date: 2026-11-28 (Africa/Cairo).

## Live browser evidence

Chromium, Firefox, and WebKit ran directly against production with separate guest contexts and normal TLS verification. The guarded preview and live-test runners were not redirected to production.

| Check | Status | Evidence |
| --- | --- | --- |
| Login page | PASS | HTTP 200, RTL document, email and password inputs in all three browsers. |
| Registration form | PASS | HTTP 200. Name, email, password and confirmation fields rendered. Only Student and Parent were offered. The blank form failed browser validity checks. |
| Existing global lock | PASS | All 15 paths in each browser returned HTTP 401 with `no-store`: homepage, eight role roots, three progress pages, teacher attendance, admin catalog, and student assignments. Guest contexts received no site-lock session cookies. |
| Site Lock administration | FAIL | `/admin/site-locks` returned HTTP 503 with `no-store` and no form in each browser. The page says the owner lock code must be configured. The runtime rejected the configured `SITE_LOCK_ADMIN_CODE` as missing or invalid. |

No registration, login submission, access-code guessing, account provisioning, or production write occurred. The global lock and production configuration were preserved. The previous rollback-only database checks do not count toward browser acceptance.

## Roles

A read-only production query found exactly the eight expected roles. Counts describe active accounts, with no account identity or credential exposed.

| Role | Active accounts | Authenticated browser acceptance |
| --- | ---: | --- |
| Owner | 1 | BLOCKED |
| Admin | 0 | BLOCKED |
| Manager | 0 | BLOCKED |
| Customer Service | 0 | BLOCKED |
| Support | 0 | BLOCKED |
| Teacher | 7 | BLOCKED |
| Student | 2 | BLOCKED |
| Parent | 0 | BLOCKED |

No dedicated accounts or stored test sessions were available locally. Existing production accounts were left untouched.

## Workflow acceptance

| # | Workflow | Status | Evidence or blocker |
| --- | --- | --- | --- |
| 1 | Registration and authentication | BLOCKED | Live forms passed. Confirmation, sign-in, sign-out and re-login require a dedicated inbox and credentials. |
| 2 | Role dashboards and navigation | BLOCKED | Guest denial passed for all eight roots. Dedicated role sessions are needed to verify navigation and actions. |
| 3 | Course creation and publication | BLOCKED | Admin catalog guest denial passed. Creation and publication require a dedicated Admin or Owner session. |
| 4 | Course enrollment and approval | BLOCKED | Requires dedicated Student or Parent and Admin or Owner sessions. |
| 5 | Teacher assignment | BLOCKED | Requires Admin or Owner and a dedicated active teacher with a teacher profile. |
| 6 | Learning group creation | BLOCKED | Live editor calls `save_learning_group`. Browser write and readback require staff access. |
| 7 | Student group membership | BLOCKED | The same live group editor accepts learner IDs. Membership persistence and isolation require dedicated fixtures. |
| 8 | Session scheduling | NOT IMPLEMENTED | Deployed schedule and session pages are read-only. Source inspection found no live UI action that creates a class session. Calendar display still needs authenticated testing. |
| 9 | Attendance recording and persistence | BLOCKED | Guest denial passed. A dedicated teacher and a qualifying past session with a frozen roster are required. |
| 10 | Course and lesson access | BLOCKED | Enrollment-based browser access and revocation require dedicated learner and staff sessions. |
| 11 | Lesson completion and progress | BLOCKED | Guest denial passed for all three progress routes. Refresh and re-login persistence require an enrolled test learner. |
| 12 | Parent visibility of linked children | BLOCKED | Requires linked and unrelated families to confirm both visibility and denial. |
| 13 | Assignment creation and submission | BLOCKED | Student guest denial passed. A dedicated teacher and enrolled student are needed. |
| 14 | Teacher application and approval | BLOCKED | Requires a confirmed test applicant, approved CAPTCHA interaction, and decision-maker session. |
| 15 | Customer service request handling | BLOCKED | Requires a dedicated assigned staff member, manager, and request created for the run. |
| 16 | Account management and permissions | BLOCKED | Requires a dedicated owner and dedicated target accounts. |
| 17 | Site Lock and session security | FAIL | Guest lock passed. Administration returned 503, and authenticated lock/session lifecycle remains unverified. |
| 18 | Unauthorized access rejection | BLOCKED | Guest access was rejected on all 15 checked paths in all browsers. Cross-account and cross-role denial still requires dedicated sessions. |

Workflow persistence after refresh and re-login remains unverified. There were no test records to clean up. Chat and payments were left disabled.

## Local defensive fix

Source review identified divergent portal routing when the global lock is active. The local patch routes authenticated requests through the same portal availability checks and reuses the verified session result. The focused regression failed before the patch and passed afterward. This patch has not been deployed. Its affected authenticated production path cannot be verified until dedicated sessions are available.

The Site Lock administration failure is a hosting configuration issue. No source change or configuration write was made to suppress the 503.

## Secure setup required to resume

1. Provision email-confirmed, active dedicated accounts for `owner`, `admin`, `manager`, `customer_service`, `support`, `teacher`, `student`, and `parent`, plus a second student and parent for isolation. The designated teacher also needs a teacher profile.
2. Put account email/password pairs in an ACL-restricted local file outside the repository, organized by role with separate keys for the second student and parent. Share only the path. Use a fresh controlled inbox for registration confirmation and complete email/CAPTCHA interaction through the approved channel.
3. For Site Lock management tests, configure a valid 16â€“128 character `SITE_LOCK_ADMIN_CODE` in Hostinger. Make that code and the existing visitor code available through the same secure local setup. Do not remove the global lock.
4. Use test-owned enrollment, course, group, and attendance fixtures only. Attendance needs a test-only past session and frozen roster because scheduling is absent from the deployed UI.

The production backup waiver was not used to change production during this acceptance pass.

Post-fix local regression passed ESLint, TypeScript, 316 unit tests, the production-mode build with test configuration, and 87 preview browser tests. None of these results substitute for the blocked authenticated production workflow checks.

## Production workflow implementation and acceptance follow-up

Release commit b6b0068 deployed successfully through Hostinger build 01a221d2-5d8c-710e-a2d1-f4c511630dbd. Incremental migration 20261128105156 added the authenticated management RPC. Production readback verified the ledger entry and no change to existing session, roster, attendance, or enrollment data during migration. A rollback-only production rehearsal passed creation, conflict rejection, editing, cancellation, retained roster, and student mutation denial.

The administrative schedule now includes a creation and editing interface with Cairo date/time, group and assigned teacher, duration, overlap validation, and future-session cancellation. Editing retains the frozen group and teacher. The release also includes the global-lock portal routing correction and the same-origin form referrer policy. Production now records 26 migrations. Hostinger confirmed native form submissions previously reached Next.js with Origin null. The updated policy retains same-origin submissions and does not send referrers cross-origin. Next.js origin checks remain enabled.

ESLint, TypeScript, 317 unit tests, 90 Playwright preview tests, and the production-configured build passed. Guest post-deploy smoke passed login HTTP 200 with the same-origin response policy, lock-protected routes HTTP 401, and lock administration HTTP 503 with no-store.

Ten confirmed production test accounts were provisioned with Supabase Auth Admin and canonical role, owner, and teacher RPCs. Credentials and the generated lock code are stored in a restricted local file outside the repository. No existing account was repurposed. Real Chromium sessions reached and refreshed the eight role dashboards with all ten accounts.

| Workflow | Status | Evidence |
| --- | --- | --- |
| Existing account authentication and role dashboards | PASS | All ten dedicated accounts signed in and refreshed at the correct role root. Post-deploy native sign-in returned 303 to the correct dashboard, and student sign-out was followed by 401 and a successful fresh sign-in. |
| New public registration and email delivery | BLOCKED | Requires a controlled mailbox and confirmation delivery. Confirmed Admin API account creation was tested separately. |
| Course creation and publication | PASS | Admin browser published a labeled synthetic course. Production row and browser reload confirmed it. |
| Enrollment request and approval | PASS | Student submitted a pending request in browser, then Admin approved it in browser. Readback and student refresh showed active enrollment. |
| Teacher assignment, group creation and membership | PASS | Admin selected the dedicated teacher and enrolled test learner in the live group editor. Production persisted all three. |
| Session scheduling | PASS | Live Admin created and edited a scheduled session, rejected a conflict, and cancelled a separate session. Database readback verified timestamps, status, and immutable roster history. Linked student and parent saw the session; an unrelated parent did not. |
| Attendance | PASS | After the scheduled start, the assigned teacher marked the enrolled test student present from the frozen roster. Database readback matched, a fresh student sign-in showed the record, and the linked parent saw it after refresh. |
| Lesson access and completion | PASS | Student completed a synthetic lesson in browser. Database readback and fresh sign-in showed 100 percent course progress. |
| Guardian and teacher progress scope | PASS | Linked parent and assigned teacher saw the QA learner; unrelated parent and learner were excluded. |
| Assignment creation and submission | PASS | Teacher published, student submitted, database readback matched, and refreshed UI showed the submission. |
| Teacher application | BLOCKED | Dedicated teacher onboarding passed by canonical RPC. Application submission and approval require the separate production CAPTCHA intake configuration and interactive challenge. |
| Customer service request handling | PASS | Live Owner assigned the synthetic request. Customer Service replied, escalated it to the dedicated Manager, and resolved it. Database readback confirmed reply, escalation and status. Manager saw the reply and technical Support could not see the general request. |
| Account management | PASS | Dedicated Owner suspended and restored only the second test student. Production activity records confirm both transitions by that Owner, and a fresh Owner session showed the restored account. |
| Unauthorized access rejection | PASS (tested scope) | Includes unrelated learner lesson denial, unrelated parent progress exclusion, and student denial of Admin catalog, and post-deploy denial of a restricted preview for an authenticated student. |
| Site Lock administration and unlock lifecycle | FAIL / BLOCKED | Hostinger confirms the key is absent. Its API masks existing values and permits only full replacement; no existing values were overwritten. The active global lock remains unchanged. A single-key hPanel update is required. |

No payment or chat capabilities were enabled. Dedicated labeled fixtures were retained for continuation.

Remaining acceptance items are the public registration email round trip, configured teacher application intake and approval, and authorized Site Lock management. The native login fix and the authenticated portal routing fix were both verified after deployment.

## Final production acceptance on 2026-11-28

This checkpoint supersedes the earlier registration, teacher intake, and Site Lock statuses. Hostinger completed deployment `01a221f5-fac4-7399-a918-dcff50acf3bf` from `b6b0068` to `liveschool.awexen.com`. It reused the deployed source and rebuilt with the added configuration. hPanel readback showed the original six variable names and the four additions. The original variables were untouched. The production migration ledger still contains 26 entries.

| Workflow | Status | Production evidence |
| --- | --- | --- |
| Site Lock administration | PASS | Configured the existing securely stored administration code as a single hPanel key. A browser passed the code challenge, created a lock on a unique synthetic path, and verified that the visitor code opened it. Admin removed, restored, and removed the scoped lock. The existing global lock stayed active and continued returning HTTP 401 to guests. |
| Student and parent public registration | PASS | Both live forms accepted submissions. The controlled inbox received both messages, and the emailed codes activated two accounts. Fresh sessions reached the student and parent portals. SQL verified one confirmed, active account per intended role before cleanup. |
| Invalid confirmation and duplicate signup | PASS | A deliberately incorrect confirmation code returned `code-invalid`. The duplicate signup returned the generic confirmation response. The controlled mailbox received no second signup message and SQL found one account for that address. |
| Password reset | PASS | The controlled inbox received the recovery code. The live form returned `message=reset`. A fresh browser rejected the old password and signed in to the student portal with the new password. |
| Teacher application and tracking | PASS | Managed Cloudflare Turnstile was restricted to `liveschool.awexen.com`. Both real browser submissions passed the production server verification and received tracking references. The student fixture showed pending, then accepted after Admin review. A separate parent fixture showed rejected after Admin review. Production SQL found exactly one application with each outcome. |
| CAPTCHA replay and tracking rate limit | PASS | One replay of the exact already-consumed synthetic application submission returned the CAPTCHA rejection and created no duplicate. The production tracking admission function allowed attempts 1 through 30 and denied attempt 31 for an isolated key. The limiter probe rolled back. Some initial scripted browser runs did not obtain a challenge token. The accepted evidence comes from successful headed sessions using real production challenges. |
| Cleanup | PASS | A transaction matched the exact 12 fixture profiles, confirmed the synthetic course and group had only fixture associations, moved the course to draft, deactivated the group, and disabled the profiles. Supabase Auth Admin then verified future ban timestamps for all 12 dedicated accounts. Synthetic attendance, enrollment, assignment, support, application, and audit history was preserved. |
| Final live smoke | PASS | A fresh browser received HTTP 401 at the guest homepage and HTTP 200 at login and teacher tracking. A retired student could no longer sign in and received no Auth session. Hostinger confirmed the same release commit and its successful build. |

No application code changed in this checkpoint. The existing regression baseline remains 317 unit tests and 90 Playwright tests. No migration was applied, and no payment or chat workflow was enabled.

The user waived verified production recovery for deployment. Point-in-time recovery remains disabled, and a recoverable off-site production backup and restore drill remain unverified.

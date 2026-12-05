# LiveSchool production teacher application verification

**Decision — BLOCKED.** On 4 December 2026 (Africa/Cairo), the deployed application still required an active student or parent account and rendered no guest submission form. Zero production applications were submitted. No application ID was created.

## Production target and migration

- The Supabase CLI identified `ttldhvtrhsaiqxddcdwa` as the healthy `liveschool` project in `eu-west-1`. The repository's Supabase endpoint and the explicitly targeted, read-only CLI connection matched that project.
- Chromium reached the [production application](https://liveschool.awexen.com/teachers/apply). Repository configuration and prior deployment evidence associate the site with this project. The deployed server's environment variables were unavailable for direct readback, so its runtime database binding was not independently verified.
- The production body of `public.submit_public_teacher_application(text,text,jsonb,text)` matched [the repository migration](../../../supabase/migrations/20261204120000_public_teacher_applications.sql) after whitespace normalization. Production also had the email-hash limiter constraint and the unique pending index on `lower(email), subject_id`.
- The migration ledger returned zero entries for `20261204120000`. The catalog confirms the inspected SQL objects exist. The absent entry is consistent with a manual SQL apply, but the ledger does not record the version. Verification used read-only CLI transactions after the Supabase connector denied access.

## Production authorization and data handling

| Check | Result |
| --- | --- |
| Guest submit RPC | `SECURITY DEFINER` with an empty search path. The server role can execute it. The anonymous and authenticated client roles cannot. |
| Application and intake tables | RLS enabled on applications, intake challenges, and rate limits. Anonymous SELECT and INSERT grants were absent on all three. Authenticated INSERT grants were also absent. |
| Private application visibility | An anonymous zero-row Data API read returned HTTP 401 with SQLSTATE `42501`. A catalog control request using the same key returned HTTP 200. No application data was retrieved. |
| Authenticated visibility and review | Policies grant application reads to active Admin and Owner accounts, or to active requesters for their own linked rows. Review RPC execution is restricted to authenticated clients among the inspected API roles, and the function checks for an active Admin or Owner. The guest admin-route request returned HTTP 401 at the site gate. |
| Pending state and account isolation | The deployed guest RPC inserts a pending application only. Requester, verified-email timestamp, and teacher-account columns are nullable. Email and IP limits and the pending uniqueness rule were verified in the deployed definition and catalog. Runtime enforcement was not exercised. |
| Tracking | The tracking page loaded for guests. The database grants tracking RPC execution to anonymous and authenticated clients. No tracking challenge or submission was attempted. |

## Production browser results

Fresh Chromium sessions checked 375, 768, and 1440 px. All three sizes showed RTL and no horizontal page overflow on login, registration, application, and tracking.

| Check | Result at all three widths |
| --- | --- |
| Login | HTTP 200. Email and password fields are required. Teacher CTA absent. |
| Registration | HTTP 200. A legacy teacher text link reaches `/teachers/apply`. The teacher CTA card is absent. The legacy phone field is optional. |
| Guest teacher application | HTTP 200. The page says “سجّل الدخول بحساب طالب أو ولي أمر نشط لإرسال طلب الانضمام.” The guest form, required application fields, and CAPTCHA widget are absent in this state. |
| Tracking | HTTP 200. Reference and email fields are present and required. No tracking lookup was submitted. |
| Protected routes | Guest requests to Admin applications and student, parent, and teacher dashboards returned HTTP 401 at the site gate. This verifies guest denial at that gate. |

## Tests not executed and remaining risks

- No guest POST, application validation, CAPTCHA challenge verification, loading or submission feedback, duplicate replay, or live rate-limit test. The production page offered no guest form, and the ledger lacked the expected version entry.
- No administrator-session readback, synthetic-row status check, or associated account or role check. The blocked submission produced no record to verify, and this run had no authorized administrator browser session.
- No production registration, existing-user sign-in or logout, or authenticated teacher, student, parent, or review journey. Public rendering and guest denial do not establish authenticated compatibility.
- Local source and mocked teacher-intake checks passed all 29 tests. The previous isolated PostgreSQL contract covered pending insertion, data isolation, duplicate handling, and rate limits. These results are local evidence only.
- The critical gap is between the deployed public application and the available database RPC. CAPTCHA runtime behavior and the trusted-proxy IP input for guest rate limiting remain unverified. The absent ledger entry also leaves migration tooling without a record of the manual application.

Verification stopped at the read-only boundary. No production migrations, schema changes, deployments, account changes, review decisions, or record deletions occurred.

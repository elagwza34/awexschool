# Final authenticated release gate

Candidate `42efe0ea0a5eadc160c8637c44b1b9ba5301bf24` on `release/remedial-sessions`. Compare with `git diff a25844f..42efe0e`. The 18-file change connects the existing remedial class UI to shared sessions, manual meeting links and attendance, and includes SQL contracts and the already-applied migration source.

## Evidence and remaining checks

| Role or workflow | Isolated result | Live browser status |
|---|---|---|
| Owner | Class creation, assignment, enrollment, scheduling, rescheduling and cancellation passed. The group RPC rejected remedial session changes. | Authenticated workflow pending. |
| Admin / delegated staff | Class management capability and revocation covered. Separate schedule grant verified in the previous production readback. Delegated scheduling browser workflow pending. | Authenticated workflow pending. |
| Teacher | Scheduling denied. Attendance recording and correction passed. Class chat and reassignment isolation passed. | Authenticated workflow pending. |
| Student | Session RLS, early link denial, eligible live-window join, class message persistence and unread counts passed. | Authenticated workflow pending. |
| Parent | Linked session view passed. Meeting and class chat access denied. | Authenticated workflow pending. |
| Group compatibility | Seeded group session and attendance preserved. Existing finance chat guard regression passed. | Baseline is still deployed. |
| Realtime | Database contracts cover persisted message and notification state. | Actual WebSocket delivery, reconnect and unread refresh remain unverified. |

The four older browser specs reach login before finding the former preview controls. Neither an approved role state directory nor a local Auth listener was configured. Current browser evidence consists of the two production guest checks, including responsive widths of 375, 768 and 1440 px.

The existing GET-only acceptance lane can use approved dedicated Owner, Admin or delegated staff, Teacher, Student and Parent sessions against existing QA records. It can check views and denials without creating accounts or records. It blocks WebSockets and mutations. The current baseline does not include the new scheduling interface, so those checks cannot establish candidate behavior before release.

Candidate mutation testing can combine isolated production-schema PostgreSQL tests with a QA-only browser application using a faithful isolated Auth/Data API runtime. An approved existing QA runtime is sufficient. A local Supabase stack is one option. If owner-approved production testing is later requested, scope it separately to named synthetic accounts with minimum role grants, a synthetic class and roster, isolated sessions and links, specific attendance and message writes, approved cleanup, and retained audit history. Customer accounts are excluded. Current rules prohibit those writes.

## Rollback

Hostinger reported build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c` as completed by UUID and as the live deployment for `a25844fd2ab75239fbb8e56ff57ba379b3342e3c`. It is already running with the installed schema. After an authorized deployment, select this retained build in hPanel Deployments → Roll back. Verify that Hostinger reports the baseline SHA again and smoke-test ordinary groups. If the artifact is no longer retained, use an owner-approved app revert/rebuild from the baseline. Keep database migrations and records in both cases. The baseline cannot provide the candidate remedial scheduling UI, and its authenticated behavior after creation of remedial sessions has not been verified. Hostinger retention is conditional on disk and inode use. [Hostinger rollback documentation](https://www.hostinger.com/support/how-to-redeploy-a-node-js-application/)

**NO-GO.** Candidate authenticated role journeys and Realtime remain open. No deployment, rollback, production SQL execution or write was performed.

## Regression run

TypeScript, ESLint, the optimized production build, 379 unit tests, and the complete isolated PostgreSQL suite passed. The isolated suite includes finance, reporting, ordinary group, remedial session, attendance, chat and intake security contracts. Production read-only Playwright passed both guest cases. The authenticated runner failed closed at its local-fixture guard.

Local Chromium chat regression passed six cases, including guest denial and accessibility at 375, 768 and 1440 px. These used the isolated preview configuration and did not exercise authenticated delivery.

## Follow-up without staging

Historical dedicated QA accounts were retired according to the production acceptance records. No replacement Owner, Admin, Teacher, Student or Parent state file was found in the workspace and the approved state directory is unset. Each live role result is blocked before browser authentication. The authenticated visit assertions now cover the role-specific remedial page and the learner write-control boundary, with an opt-in existing synthetic class for class-detail checks. The retired preview mutation specs were left untouched and were not rerun.

For the minimum read-only setup, make valid state files for the five dedicated roles available in an access-restricted local directory. Use established approved QA identities, with current Site Lock sessions. Set `LIVESCHOOL_QA_STATE_DIR` to that absolute path and `LIVESCHOOL_QA_READONLY=1`. For scoped detail assertions, set `LIVESCHOOL_QA_REMEDIAL_CLASS_ID` to an existing approved synthetic class visible to its assigned teacher, enrolled student and linked parent. Run the read-only runner with `--grep '(owner|admin|teacher|student|parent) can open'`. Keep credentials outside Git and chat.

For isolated WebSocket tests, the checked-in runner requires test-mode Auth and Realtime at loopback port 54321, an isolated PostgreSQL endpoint at 54322, and the test app on 3100. There is no running Auth/Realtime fixture here. The read-only production lane intentionally blocks WebSockets.

If an owner later authorizes a production write test, the fixture scope is five dedicated identities, one synthetic class with one assigned teacher and one enrollment, one linked guardian, two synthetic sessions for cancellation and attendance, test meeting URLs, one attendance record with one correction, and one class thread with test messages and read-state changes. Specify who may create each record, a test window and cleanup rules that preserve required history. No such write is authorized in this run.

The candidate remains `42efe0e` and the Hostinger baseline remains the completed build for `a25844f`. Candidate scheduling, meeting and attendance browser interactions cannot be verified against the older deployed UI.

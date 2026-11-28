# Implementation report

This run verified production API object discovery and backup metadata, captured a route inventory, and ran independent local lint, TypeScript and unit checks. Only audit documents were added. No application source, migrations, production schema, data, account, or deployment was changed.

The requested sequential execution stopped before production modifications because the verified recovery prerequisite was unmet and full SQL metadata access failed. Existing working-tree attendance, catalog and template edits predate this run.

## Local follow-up

- The attendance UI delegates to `loadAttendanceData()` for teacher, student and parent reads. Teacher forms require an available frozen snapshot. A regression test verifies that missing snapshots expose zero save forms. The production read credential and JWT-aware mutation path were preserved pending hosted permission verification.
- The alternate homepage reads the published education hierarchy. Fixture fallback is labeled and limited to explicit test mode. The shared grade finder takes explicit inputs. My Courses already separates errors and test-only fixtures, and its regression coverage remains in place.
- Student progress and subscriptions remain restricted preview routes under the proxy?s live-route allowlist. Progress still needs an approved authoritative activity and completion model. Subscription activation requires an approved commercial lifecycle and verified payment-backed records. No restricted workflow was enabled.


## Site Lock and lesson progress follow-up

Site Lock tests exercise the same owner, global, path-specific, assets, cookie and throttling assertions. Each browser run gets a fresh server and lock store. The unlock assertion uses the static FAQ route, which remains meaningful without catalog data. Cleanup submits the real owner removal form and verifies removal. The preview runner uses loopback HTTPS with an ephemeral certificate so WebKit sends Secure cookies. Production lock code is untouched.

Migration `20261128013202_student_lesson_completions.sql` adds an append-only per-student, per-lesson completion record. The authenticated session supplies learner identity. Database policy requires an active student role, an active enrollment and the existing course lesson authorization. Client grants permit insertion of the lesson ID only. Duplicate submissions recover the existing completion. The existing authorized lessons page shows progress against visible lessons and leaves progress unavailable when the database model cannot be read. No historic progress is inferred. Parent and teacher completion access, assessment aggregation and the restricted progress dashboard are outside this model.

## Authoritative dashboard progress and guardian scope

Student, parent and teacher progress routes now use one authenticated summary RPC. It reports eligible active enrollments in published courses, total lessons, completed lessons and last completion. Students see their own records, parents see active linked learners, and teachers see active learners enrolled in their assigned courses or their active course groups. Revoking enrollment removes visibility while retaining completion history. Raw completion rows remain student-owned. Guest requests to all three routes redirect to login.

Attendance now reads through the session client using the production RLS grants confirmed in the catalog. Attendance and schedule share a session-based guardian resolver. Schedule retains its privileged group membership lookup because production does not grant authenticated access to `group_members`. Other staff service-role call sites require individual review.

Production reported the required lesson-progress tables, columns and helper grants. The incremental completion table and summary RPC are still local. Production authenticated acceptance has not run. Chat has no deployed public chat RPC and the current application exposes read-only fixtures only in explicit test mode. No approved live chat workflow was found in the current release evidence.

## Authorized production release

Production ledger repair and lesson completion DDL were applied transactionally via the Management API. Release commit 97d8c03 was pushed to the existing Hostinger GitHub main auto-deployment workflow. The production-configured local Next.js build passed.

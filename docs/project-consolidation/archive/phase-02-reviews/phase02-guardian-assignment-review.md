# Phase 02 guardian and assignment authorization review

## Scope and evidence

Read-only review of `D:\Projects-code\liveschool-integration` and the 2026-11-26 production contract. No credentials were inspected, no repository/production changes were made, and no runtime or production exploitation was performed. Reproductions below are proposed synthetic isolated-database tests. Production contains zero assignments, submissions, guardian links, and group members, so these are code/catalog findings, not observed incidents. The production contract is authoritative; the older canonical migration is not equivalent to production.

## Permissions that are correct

- Live pages/actions call `getAccount()`, which requires confirmed email, active profile, and a current role; owner is owner-only (`src/features/auth/supabase-server.ts:37-49`). Disabled actors and removed roles therefore cannot use these application paths.
- Student submission identity is the authenticated account, not form input; an assignment outside active enrollment in a published course is rejected (`src/features/dashboards/live-assignment-actions.ts:27-41`). Cross-course submission is blocked.
- Teacher scope is the union of owned published courses and published courses with an active assigned group (`live-assignment-access.ts:9-19`). Publishing/reviewing another course is blocked (`live-assignment-actions.ts:11-24,44-57`). Same-course cross-group review is presently permitted; its correctness depends on BIZ-006 below.
- Parent reads are restricted to linked learner IDs, multiple children remain distinct, and no submission query runs without a child (`live-assignments.tsx:25-30`). Removing the current guardian link revokes application assignment, catalog, and lesson access.
- Direct PostgREST access to assignments/submissions is denied to anon/authenticated users; RLS is enabled and there are no policies or assignment RPC. Only service-role INSERT/SELECT appears in table grants (contract `table_privilege_matrix`: `course_assignments`, `course_assignment_submissions`). Service-role use is therefore the application boundary, not RLS.
- Enrollment request/review RPCs require active roles and guardian links and refuse unresolved identity activation (contract functions `request_course_enrollment`, `review_course_enrollment_as_admin`).

## Confirmed defects

### G1 — High: unresolved legacy student identity authorizes lesson bodies

**Evidence:** `06_PHASE_01_7_MIGRATION.sql:376-393` accepts `student_id IS NULL AND requester_id = learner`; `:434-439` reuses that fallback for students. The public security-definer wrapper is at `:457-465` and production contract function `can_read_course_lessons`; the production lesson policy calls it (contract `Read authorized course lessons`). In contrast, the catalog explicitly withholds “open lessons” for unresolved rows (`src/app/(public)/courses/[courseId]/page.tsx:84-90`), and enrollment RPCs reject activation/re-request.

**Root cause:** a legacy visibility fallback became an authorization rule.

**Reproduction:** seed published course C, active student S, and active legacy enrollment `(C,S,student_id=NULL)`. Negative: S requests `can_read_course_lessons(C)`/reads lesson bodies; expected `false`/no body, actual `true` and RLS-readable bodies. Positive control: authoritative enrollment `(C,S,student_id=S)` succeeds.

**Narrow fix/tests:** remove the fallback from lesson authorization (preferably the active-enrollment authorization helper), retaining unresolved rows only for read/error handling. Test legacy denial, authoritative success, and no lesson-body leakage through direct session PostgREST.

### G2 — High: guardian RLS trusts a lingering link after parent or learner revocation

**Evidence:** production policies `Guardians can read linked student enrollments` (contract `:443-470`), `Guardians can read their links` (`:503-510`), and `Guardians can read linked student profiles` (`:533-540`) check only IDs. They do not require an active parent role/profile or active learner status/student role. Canonical policies repeat this (`20261124010000_unified_database_reconciliation.sql:1338-1349`). `getAccount()` protects the UI, not direct session-client PostgREST.

**Root cause:** relationship-only RLS; enrollment validation occurs on insert/update and does not revoke existing rows when roles, profiles, or links change.

**Reproduction:** active link P→L, then disable P or remove its parent role while retaining the link. Direct authenticated SELECT of links, L’s profile, and L’s enrollments: expected zero/own-only, actual linked rows. Positive control: active current parent sees only linked rows; deleted link returns zero.

**Narrow fix/tests:** add active-parent checks to guardian policies and active learner/student checks where learner data is exposed. Test disabled parent, removed parent role, deleted link, disabled learner, and removed learner role. Historical-access exceptions require the product decision below.

### G3 — High: parent assignment scope retains disabled learners

**Evidence:** `live-assignment-access.ts:21-28` uses a non-inner embedded profile filter and maps every returned `student_id`; it never removes rows whose `profiles` relation is null. PostgREST left-embed semantics can retain the parent row with `profiles: null`. The catalog already uses the correct post-filter pattern (`catalog-data.ts:67-76`). No active student-role check exists; active enrollments survive role removal.

**Reproduction:** current parent link to disabled learner L, active enrollment, assignment and submission. Negative: parent assignment page; expected no L course/submission, actual L remains in `scope.students`, the course enters scope, and L’s private response can be read. Positive control: active linked learner remains visible.

**Narrow fix/tests:** use `profiles!inner(status)` and/or post-filter non-null active profiles, then intersect with current active student roles. Add unit cases for `profiles:null`, revoked student role, multiple children, and unlinked learners; existing mocks omit these cases.

### G4 — High: parent lesson authorization ignores learner deactivation

**Evidence:** `06_PHASE_01_7_MIGRATION.sql:442-451` requires active parent, link, and active enrollment, but not active learner role/profile.

**Reproduction:** active parent P linked to disabled learner L with active enrollment in published C. `can_read_course_lessons(C)` and lesson SELECT: expected denial, actual success.

**Narrow fix/tests:** require active learner status and current student role in the parent branch. Test disabled learner, removed student role, revoked link, and active positive control through both RPC and RLS.

## BIZ-006 — business decision required, not an automatic fix

Production `course_assignments` has only course/title/instructions/due date (`phase02-production-contract.json`, table `course_assignments`): no group, creator, audience, or recipient snapshot. Live behavior is therefore **course-wide and dynamic**: every actively enrolled student sees/submits, and any teacher scoped to the course can review every submission. The preview workspace instead snapshots a group roster (`src/features/assignments/context.tsx:37-74,78-114`) and is explicitly non-persistent; it does not establish the backend rule.

Choose and document:

1. **Course-wide dynamic audience:** current student visibility and course-wide teacher review are correct, subject to G1-G4. Decide whether a group-assigned teacher may publish for the whole course or only the owner may publish.
2. **Group/roster-snapshot audience:** current implementation is insufficient. Same-course cross-group review would be High exposure. Add a group/audience or recipient snapshot and enforce teacher-group, submitter-recipient, and reviewer-roster checks; migrate existing rows deliberately.

Also decide whether historical records remain visible after learner deactivation, whether one parent may enroll multiple children in the same course, and whether admins receive a review workflow. Multiple children are currently isolated when separate authoritative learner IDs exist, but `(requester_id,course_id)` uniqueness, RPC `enrollment_learner_conflict`, and `page.tsx:48-56` prevent one parent requesting the same course for a second child. That is a schema/product limitation, not cross-child leakage.

## Release checks and regression plan

- Verify service-role `UPDATE(feedback)` on submissions. The contract exposes table-level INSERT/SELECT only, while canonical migration `:1497` grants the column update; the artifact has no column-privilege inventory, so absence cannot be confirmed. If absent, review fails functionally.
- Consolidate later production hardening: canonical lesson/enrollment policies (`20261124010000_unified_database_reconciliation.sql:1379-1401`) are broader than production. A clean rebuild is not production-equivalent.
- Run isolated session-JWT RLS tests for G1-G4 and action tests for own/unlinked, unpublished, revoked, legacy, multiple-child, cross-course, and the chosen BIZ-006 audience rule. Include direct PostgREST, RPC, service-role success/failure, and feedback-grant checks.

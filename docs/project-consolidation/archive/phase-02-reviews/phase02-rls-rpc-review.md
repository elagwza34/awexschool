# LiveSchool Phase 02 — production RBAC/RLS/RPC review

## Scope and evidence

Read-only review of snapshot `2026-11-26T19:59:50Z`: 47 public/storage relations, 30 policies, 15 public functions and 172 grants. No production connection, migration, credential access or repository change was made. Evidence aliases: **C** = `D:\Projects-code\liveschool-phase02-backup-20261126\phase02-production-contract.json`; **A** = `D:\Projects-code\liveschool`; **M** = `D:\Projects-code\liveschool-integration\06_PHASE_01_7_MIGRATION.sql`; **K** = `D:\Projects-code\liveschool-integration\supabase\migrations\20261124010000_unified_database_reconciliation.sql`.

`ownerClient()` is service-role and bypasses RLS (`A\src\features\auth\supabase-server.ts:29-35`). Portal checks require confirmed Auth, active profile and own-role reads (`:37-49`; `A\src\components\layout\portal-boundary.tsx:15-17`), but do not protect direct PostgREST calls or service-role queries. Current nonzero application roles are owner/student/teacher only (C:4-8); other rows below describe the contract.

## Role-operation matrix

Common direct SQL: every authenticated role has SELECT on own identity and public lookup/published-course data; **no business role has direct INSERT/UPDATE/DELETE on public base tables** (audit-view exception below). Anonymous base-table SELECT is limited to published `courses`/`course_units` and `grades`/`stages`/`subjects` (C:4211-4460). Service-role writes are application capabilities, not business-role grants.

| Role | Declared routes / Server Actions | Direct SELECT beyond common | RPC EXECUTE / effective authorization |
|---|---|---|---|
| owner | `/admin/*`; owner-only account creation, deletion, roles/settings | All enrollments, teacher applications, review events | Admin RPC set; lessons; tracking challenge |
| admin | `/admin/*` except owner-only account mutations | All enrollments, teacher applications, review events | Admin RPC set; lessons; tracking challenge |
| manager | `/manager/*`; scoped service aggregate reads | None privileged | No privileged RPC |
| support | `/support/*`; scoped support/operations reads | None privileged | No privileged RPC |
| teacher | `/teacher/*`; assignment publish/review, attendance | Accessible sessions and all session attendance/events/roster rows; entitled lessons; group chat | Attendance, lessons, tracking |
| student | `/student/*`; assignment submission, enrollment | Own/legacy enrollments; accessible session rows; entitled lessons; group chat | Enrollment, lessons, teacher intake, tracking |
| parent | `/parent/*`; child enrollment/views | Guardian links, linked profiles/enrollments and accessible session rows; entitled child lessons | Child enrollment, lessons, teacher intake, tracking |
| anonymous | Public catalog/teachers/groups/course pages; intake/tracking | Published courses/units and lookups only | Tracking only |

Admin RPC set = `acknowledge_legacy_enrollment_as_admin`, `complete_teacher_onboarding`, `review_course_enrollment_as_admin`, `review_teacher_application_as_admin`, `save_learning_group`. `approve_group_join_request_as_admin` and `reserve_group_seat` are postgres-only. Several actions above currently fail; see F5.

## Confirmed findings

### F1 — Medium — inactive/revoked users retain direct reads

**Evidence:** own-role, guardian/student/legacy-enrollment, own/linked-profile and own-application policies contain only identity/link predicates, not active-profile/current-role checks (C:364-370, 443-470, 533-550, 643-650); authenticated SELECT grants exist. **Reproduction:** keep a valid JWT, deactivate the profile or remove its role, then GET those rows through PostgREST. **Expected:** immediate denial. **Actual:** rows remain readable independently of the portal gate. **Fix/test:** add active-profile and appropriate current-role predicates, preferably through a locked-down helper; test identical JWTs before/after deactivation and role revocation.

### F2 — Medium — session access exposes every learner’s roster/attendance

**Evidence:** all four policies authorize solely by `can_access_attendance_session(session_id)` (C:563-600); grants are authenticated SELECT (C:1665-1826). Thus the policy contract cannot isolate learner rows. The canonical helper grants access when any roster student or linked child is present (K:1146-1186); production helper semantics remain an evidence gap. **Reproduction:** as one roster student, select `session_attendance`, events and roster entries for an accessible session; repeat as parent. **Expected:** only self/linked child. **Actual with canonical helper:** every student ID, display name, status and event in that session. **Fix/test:** split teacher and learner policies; constrain learner rows to `auth.uid()` or guardian-linked `student_id`. Test three students plus an unrelated parent.

### F3 — Medium — public directory/catalog exposes inactive or revoked teachers

**Evidence:** the direct policy requires `is_active_teacher`, but anon/authenticated lack table grants and public pages use RLS-bypassing `ownerClient()` (C:653-660, 2228-2240; `A\src\app\(public)\teachers\page.tsx:9`; `A\src\app\(public)\teachers\[teacherId]\page.tsx:9-10`; `A\src\features\catalog\live-catalog.ts:5,20,28`). **Reproduction:** deactivate a teacher or remove the teacher role, then request `/teachers`, the profile URL and a published course embedding that teacher. **Expected:** omission. **Actual:** name, bio, qualifications/experience and portrait remain public. **Fix/test:** use an invoker client or explicitly join active profiles/current teacher roles server-side; test directory, detail and embedded catalog after revocation.

### F4 — Low — public application tracking bypasses ownership and rate limits

**Evidence:** `track_teacher_application` requires an actor/email-bound, unused challenge and consumes rate limits (C:338-364), but the page performs service-role SELECT by bare application UUID (`A\src\app\(public)\teachers\track\page.tsx:7-19`; service SELECT grant C:2010). **Reproduction:** anonymous GET `/teachers/track?reference=<known UUID>`. **Expected:** challenge/ownership verification. **Actual:** status oracle without either. **Fix/test:** route through the hardened RPC and challenge flow; test wrong actor/email, expired/consumed challenge and throttling.

### F5 — Medium — application mutations drift from the hardened production contract

**Evidence:** onboarding calls obsolete four-argument RPC with `p_actor` (`A\src\features\teachers\teacher-onboarding-actions.ts:55-57`); production is three-argument, authenticated-only (C:167-183). Group save similarly sends obsolete `p_actor` (`A\src\features\enrollments\group-admin-actions.ts:35-39`; C:300-317). Attendance directly upserts without `marked_by`/events (`A\src\features\dashboards\live-attendance-actions.ts:19-21`), while service role is SELECT-only and the hardened RPC is authenticated-only (C:1665-1703, 185-203). Feedback UPDATE, enrollment upsert/review and teacher-application insert/review are also denied by production grants (`A\src\features\dashboards\live-assignment-actions.ts:48-49`; `A\src\features\catalog\enrollment-actions.ts:18-20`; `A\src\features\catalog\catalog-admin-actions.ts:44-50`; `A\src\features\teachers\application-actions.ts:36-40,51`; C:2010, 4296-4322, 4339-4354). **Reproduction:** execute each action as its intended role. **Expected:** validated success. **Actual:** signature/permission errors; fail-closed outage, not current escalation. **Fix/test:** call actor-bound RPCs through `sessionClient`, never restore broad service writes; add catalog-driven integration tests. Attendance must use the immutable-roster RPC.

### F6 — Low — parent assignment scope misses parent-created enrollments

**Evidence:** enrollment stores `requester_id=parent`, `student_id=child` (C:205-221), but assignment scope filters `requester_id` by child IDs (`A\src\features\dashboards\live-assignment-access.ts:13-16`). **Reproduction:** parent opens assignments after child enrollment. **Expected:** child’s active courses. **Actual:** empty/partial scope; fails closed. **Fix/test:** filter authoritative `student_id` and test both parent- and student-created enrollments.

## Inferred, conditional and business decisions

- **High, unverified:** `course_enrollment_review_audit` has broad anon/authenticated/service ACLs including DML (C:931-999, 3105-3249). M:309-326 declares `security_invoker=true`, but production `reloptions` is not exported. Verify it read-only. If invoker mode is absent, anonymous SELECT could bypass enrollment RLS; if present, base grants/RLS contain access. Revoke unnecessary DML regardless and test anon denial, learner scoping and admin visibility.
- Internal `liveschool_internal` bodies/ACLs are absent from the export; helper semantics above come from K/M, not direct production catalog proof.
- **Conditional exposure:** group-chat SELECT remains for active assigned teachers/group members (C:373-410), although UI is preview-only and message INSERT has no grant. Decide whether historical reads are intended; otherwise revoke SELECT. Direct-chat RPC and attachment bucket are absent.
- Decide whether classmates’ attendance, whole-session parent rosters, post-revocation read windows, self-selected parent role before linkage, and manager/support aggregate service reads match product policy.

## Verified non-findings

All public tables have RLS; all exported application SECURITY DEFINER functions use `search_path=""`; the event trigger alone uses `pg_catalog`. No caller-controlled actor parameter was found in exported functions. Storage has zero buckets/policies; broad storage ACLs are not exploitable exposure. No confirmed cross-course/group operations or assignment-read leak was found.

# Feature relationship matrix

| Relationship | Application path | Database authority and scope | Audit disposition |
|---|---|---|---|
| Stages, grades and subjects | /stages, /grades/[gradeId], /subjects, Admin structure | Published catalog reads and catalog FKs | Guest unavailable states tested. Per-record publication scan remains open. |
| Subject, curriculum and course | /admin/curricula, /admin/catalog, /courses | Catalog entities, relationships and published course filters | Trace application and migration sites in inventory. |
| Course, teacher and lessons | /admin/teachers, /teacher/courses, learner course routes | Assigned teacher and published course/lesson access | Teacher links into public route. LS-007. |
| Course, group and learner | /admin/enrollments, /admin/group-requests, /teacher/groups | Course enrollment, learning groups and group membership | Approval and membership are distinct records. The legacy Admin enrollment route is gated; the group-requests route is the live entry in this list. |
| Group, schedule and session | /teacher/sessions, /admin/schedule, role calendars | Session persistence, assignment and group reads | Historical workflow verified. Context handoff gap LS-007. |
| Session and attendance | /teacher/attendance, /student/attendance, /parent/attendance | Frozen roster snapshot, entries, attendance and attendance events | Scope is assigned teacher, student or linked guardian as applicable. |
| Course and assignment | Role assignment routes | course_assignments, course_assignment_submissions | Teacher/student transition verified previously. Context preservation open. |
| Course, exam and results | /exam-management, /exams, /exams/[attempt] | academic scopes, exams, versions, attempts, grades and releases | Approved publication gate. Current all-scope production run pending. |
| Lesson and progress | Learner routes and role progress | lesson_completions with unique student/lesson and relationship-scoped RPCs | Zero orphaned lesson references in the fresh scoped integrity query. |
| Enrollment and academic access | /courses, /student/courses, /student/learn/[courseId] | Enrollment plus course access rules and managed entitlements | Preserve approved legacy entitlement mapping. |
| Payments and subscriptions | /finance | finance offers, methods, orders, claims, entitlements and controlled finance RPCs | Config gate. See LS-011. |
| Refund and balance | /finance | finance refunds and postings | Historical reversal suite and contract. Fresh client/accounting acceptance pending. |
| Teacher and earnings | /teacher/finance, /finance | finance agreements, earnings, payouts | Preserve separation of review, authorization and posting. |
| Guardian and learner | /parent/courses/[childId], /parent/progress | guardian_links and active role checks | Prior isolation acceptance. The legacy child detail URL is gated. Design a live learner context around existing scoped reads. |
| Messages and participants | /messages; legacy aliases | Scoped messaging RPCs and private inbox channel | Prior authenticated Realtime acceptance and current guest integration. |
| Tickets and staff | /customer-service/requests, /support/requests, /manager/requests | Assigned/service scope, support_request_activity | Authorized case trace. Some cross-case transitions lack direct URL state. |
| Notification and destination | /notifications, compact inbox | in_app_notifications user policy, private Realtime, event resolver | Thread and ticket paths retain identity. Other notices are often list-level. LS-005. |
| Reports and source records | /reports | Role-scoped activity RPC aggregates | Date, scope, domain, comparison, drill-down and page CSV. Aggregate slices have limited entity-level links. |
| Settings and actual enforcement | /admin/settings, Site Lock and platform config | Settings persistence and proxy enforcement | Site Lock active in fresh guest observation. Existing controls have isolated preview tests. |

The [source dependency inventory](01_COMPLETE_SYSTEM_INVENTORY.md) traces local imports and database calls. The [catalog](16_PRODUCTION_CATALOG_EVIDENCE.md) records deployed declarations. Catalog and source evidence describe architecture. Production acceptance evidence is required for complete business execution.

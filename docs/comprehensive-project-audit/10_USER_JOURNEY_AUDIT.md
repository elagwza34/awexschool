# User journey audit

These are workflow traces and earlier acceptance references. Fresh production mutations were outside audit scope. Expected outcomes and authorization boundaries are included for each role.

## Owner

Start: the role homepage (/owner). Uses Admin homepage. Owner additionally sees platform settings and owner administration controls.

Expected workflow: Review safety/financial signals, inspect authorized aggregate, open responsible workspace and record decision. Retain owner-only delegation; show private communication metadata only where approved.

Gaps and data dependencies: LS-001, LS-002, LS-006, LS-011. See the [role report](dashboards/owner.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Admin

Start: the role homepage (/admin). Account/role and platform metrics, shortcuts, Owner-only controls conditionally present.

Expected workflow: Open teacher/application or course, take scoped action, continue into enrollment or group without losing selected record. Prohibit owner-only controls for Admin.

Gaps and data dependencies: LS-003, LS-004, LS-005, LS-007, LS-009. See the [role report](dashboards/admin.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Manager

Start: the role homepage (/manager). Three exact global counts for published courses, teacher profiles and pending enrollments.

Expected workflow: Open assigned work, review its case history, route it to the responsible team and preserve audit trail. Validate any platform-wide aggregate with the approved responsibility matrix.

Gaps and data dependencies: LS-003, LS-004, LS-008. See the [role report](dashboards/manager.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Customer Service

Start: the role homepage (/customer-service). Scoped ticket totals and activity/request shortcuts using the live service view.

Expected workflow: Find assigned case, reply or escalate, confirm status and resume from the same case. Financial confirmation remains separately authorized.

Gaps and data dependencies: LS-003, LS-005, LS-010. See the [role report](dashboards/customer-service.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Support

Start: the role homepage (/support). Technical variant of scoped ticket totals and shortcuts.

Expected workflow: Open assigned issue, review correspondence, update status and resolve. Escalation requirements apply only after approved assignment policy.

Gaps and data dependencies: LS-003, LS-005, LS-010. See the [role report](dashboards/support.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Teacher

Start: the role homepage (/teacher). Identity, scoped assigned-course/enrollment counts and published course list.

Expected workflow: Open next assigned session, record frozen-roster attendance, then review group progress and assessments in context.

Gaps and data dependencies: LS-003, LS-005, LS-007, LS-009. See the [role report](dashboards/teacher.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Student

Start: the role homepage (/student). MyCourses overview, enrollment status counts, discovery shortcut, enrolled courses and activity details where available.

Expected workflow: Discover, enroll, continue authorized lessons, complete work, and see persisted results. Keep authorized subscriptions separate from legacy preview.

Gaps and data dependencies: LS-003, LS-005, LS-007, LS-012. See the [role report](dashboards/student.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

## Parent

Start: the role homepage (/parent). MyCourses overview with actively linked-child scope and shared enrollment summary pattern.

Expected workflow: Select an active child, review academic indicators, follow to a related authorized record, and preserve child selection across views.

Gaps and data dependencies: LS-003, LS-005, LS-007, LS-012. See the [role report](dashboards/parent.md), [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) and [historical acceptance](../production-reconciliation/10_LIVE_ACCEPTANCE_TEST_REPORT.md).

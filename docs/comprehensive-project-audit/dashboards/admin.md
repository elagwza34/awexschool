# Admin dashboard

## Current organization

/admin, /admin/catalog, /admin/teachers, /admin/group-requests, /messages, /admin/schedule, /admin/assignments, /account.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Account/role and platform metrics, shortcuts, Owner-only controls conditionally present.

## Proposed navigation

1. Overview
2. People: Users, Teachers, Applications, Team
3. Academics: Structure, Curriculum, Courses, Groups, Enrollment
4. Delivery: Schedule, Assignments, Exams
5. Finance and reports
6. Messages and notifications
7. Settings if eligible

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Approval queues
| 2. class/schedule exceptions
| 3. publishing tasks
| 4. activity and scoped metrics
| 5. settings shortcut
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Open teacher/application or course, take scoped action, continue into enrollment or group without losing selected record. Prohibit owner-only controls for Admin.

Placement, missing links, gaps and regression requirements: LS-003, LS-004, LS-005, LS-007, LS-009. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

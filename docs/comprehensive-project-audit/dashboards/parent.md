# Parent dashboard

## Current organization

/parent, /parent/courses, /parent/progress, /parent/schedule, /parent/attendance, /parent/assignments, /messages.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: MyCourses overview with actively linked-child scope and shared enrollment summary pattern.

## Proposed navigation

1. Overview
2. Learner: Courses, Progress, Attendance, Schedule
3. Assessments: Assignments, Exams and results
4. Authorized subscriptions
5. Messages, notifications, Help
6. Account

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Linked learner selector
| 2. attendance and due work
| 3. progress and released results
| 4. authorized subscription notices
| 5. teacher/support contact
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Select an active child, review academic indicators, follow to a related authorized record, and preserve child selection across views.

Placement, missing links, gaps and regression requirements: LS-003, LS-005, LS-007, LS-012. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

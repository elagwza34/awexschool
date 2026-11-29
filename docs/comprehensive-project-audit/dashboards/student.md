# Student dashboard

## Current organization

/student, /student/courses, /student/progress, /student/schedule, /student/attendance, /student/assignments, /messages.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: MyCourses overview, enrollment status counts, discovery shortcut, enrolled courses and activity details where available.

## Proposed navigation

1. Overview
2. Learn: Courses, Progress
3. Schedule and attendance
4. Assessments: Assignments, Exams and results
5. Subscriptions
6. Messages, notifications, Help
7. Account

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Continue a course
| 2. earliest schedule and deadlines
| 3. results and progress
| 4. enrollment or subscription notices
| 5. support
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Discover, enroll, continue authorized lessons, complete work, and see persisted results. Keep authorized subscriptions separate from legacy preview.

Placement, missing links, gaps and regression requirements: LS-003, LS-005, LS-007, LS-012. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

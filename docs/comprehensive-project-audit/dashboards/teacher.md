# Teacher dashboard

## Current organization

/teacher, /teacher/profile, /teacher/courses, /teacher/groups, /teacher/sessions, /teacher/finance, /teacher/schedule, /teacher/attendance, /teacher/assignments, /teacher/progress, /teacher/reviews, /messages.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Identity, scoped assigned-course/enrollment counts and published course list.

## Proposed navigation

1. Overview
2. Teach: Courses, Content, Groups
3. Deliver: Schedule, Sessions, Attendance
4. Assess: Assignments, Exams, Reviews, Progress
5. Earnings and reports
6. Messages and notifications
7. Profile

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Next session and roster
| 2. grading and review queue
| 3. assigned groups and course exceptions
| 4. progress and earnings links
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Open next assigned session, record frozen-roster attendance, then review group progress and assessments in context.

Placement, missing links, gaps and regression requirements: LS-003, LS-005, LS-007, LS-009. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

# Manager dashboard

## Current organization

/manager, /manager/requests, /messages; Team and Activity are preview-backed routes and currently redirect to section-unavailable.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Three exact global counts for published courses, teacher profiles and pending enrollments.

## Proposed navigation

1. Overview
2. Work: Requests, escalations
3. Team: Assigned staff, activity
4. Reports: Operations, scoped finance if delegated
5. Communication: Messages and notifications
6. Account

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Assigned escalations
| 2. team workload
| 3. recent events
| 4. authorized summaries and reports
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Open assigned work, review its case history, route it to the responsible team and preserve audit trail. Validate any platform-wide aggregate with the approved responsibility matrix.

Placement, missing links, gaps and regression requirements: LS-003, LS-004, LS-008. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

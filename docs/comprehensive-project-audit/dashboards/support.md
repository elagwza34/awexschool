# Support dashboard

## Current organization

/support, /support/requests, /support/activity, /messages.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Technical variant of scoped ticket totals and shortcuts.

## Proposed navigation

1. Overview
2. Work: Assigned technical cases, activity
3. Reports: Operations
4. Communication: Messages and notifications
5. Account

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. Assigned incidents
| 2. active resolutions
| 3. recent technical activity
| 4. scoped operational summary
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Open assigned issue, review correspondence, update status and resolve. Escalation requirements apply only after approved assignment policy.

Placement, missing links, gaps and regression requirements: LS-003, LS-005, LS-010. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

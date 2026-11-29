# Customer Service dashboard

## Current organization

/customer-service, /customer-service/requests, /customer-service/activity, /messages.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Scoped ticket totals and activity/request shortcuts using the live service view.

## Proposed navigation

1. Overview
2. Work: Assigned requests, escalation follow-up
3. Reports: Operational and delegated finance
4. Communication: Messages and notifications
5. Account

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. New assigned cases
| 2. unresolved follow-ups
| 3. escalated cases
| 4. recent updates
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Find assigned case, reply or escalate, confirm status and resume from the same case. Financial confirmation remains separately authorized.

Placement, missing links, gaps and regression requirements: LS-003, LS-005, LS-010. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

# Owner dashboard

## Current organization

/owner redirects to /admin. The Admin role strip applies.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

Homepage: Uses Admin homepage. Owner additionally sees platform settings and owner administration controls.

## Proposed navigation

1. Overview
2. Governance: Accounts, delegation, audit
3. Business: Executive reports, finance
4. Operations: Queues, system health
5. Communications: Messages, notifications
6. Settings

## Proposed homepage wireframe

```text
[Role identity] [Account] [Messages] [Notifications]
[Domain navigation]
| 1. System and recovery alerts
| 2. decisions awaiting Owner
| 3. financial and academic trends
| 4. privileged activity
| 5. delegated Admin workspace
```

The first visible block serves the role's immediate decision. Summary, trends and settings follow the actionable work. Shared utilities should occupy one consistent location. Preserve Arabic RTL and existing brand tokens.

## Workflow and implementation

Review safety/financial signals, inspect authorized aggregate, open responsible workspace and record decision. Retain owner-only delegation; show private communication metadata only where approved.

Placement, missing links, gaps and regression requirements: LS-001, LS-002, LS-006, LS-011. Review the [issue register](../22_MASTER_ISSUE_REGISTER.md) for individual causes, risks and priorities. Reuse existing scoped reads and capability checks. Preserve authorized record identifiers and filter state, enforce record scope on destination pages, and test at desktop and mobile widths.

Current structure is source-reviewed. The prior live release passed scoped authenticated scenario checks; this audit did not reactivate retired QA accounts.

# Proposed implementation plan

Local implementation was authorized on 11 December 2026. Production deployment and SQL execution remain outside authorization. See the [working checkpoint](remediation-checkpoint.md). Preserve applied migrations, role/module boundaries, and current production data. Sequence dependent changes against one identified candidate and an approved isolated environment.

| Order | Owner | Proposed work | Exit gate |
| --- | --- | --- | --- |
| 0 | Release owner, DevOps and database owner | Confirm active Hostinger SHA, build metadata, canonical migration ledger, approved read-only identities, commercial rollout scope and current recovery evidence. | Verified artifact and runtime metadata. Named owners. Recovery point and rollback path documented. |
| 1 | Full-stack, database and QA | Agree on assignment archive, retain/review semantics and role policy. Put scope and lifecycle enforcement together; remove misleading controls and report actual mutation outcomes. Assess narrow forward grants. | Owner/Admin, Teacher, Student and Parent contract passes for archive, restore, read history, late submissions, stale records, role revoke and linked-sibling isolation. |
| 2 | Data, product and QA | Fix attendance reporting to use the Cairo interval, canonical eligible roster and held-status rules. Derive weekly aggregates and remedial breakdown from those records. Make partial errors visible. | Hand-calculated fixture matches report and export, including cancellations, midnight/DST, mixed cohorts, error injection and page-cap boundaries. |
| 3 | Engineering, security and QA | Restore unit import/test loading, resolve Owner policy assertion, align proxy/upload limits, review new grants and triage dependency findings. Add focused cases where existing coverage lacks negative paths. | Fresh unit, lint, typecheck and clean build on one candidate. Isolated SQL/database contracts and role coverage pass. |
| 4 | Product, QA and accessibility | Retest public discovery, staff handoffs, signup/recovery, meetings, message history, exams, reports and receipt behavior. Complete keyboard, screen reader, mobile RTL and browser coverage. | Approved requirement-to-journey matrix, scoped negative checks and evidence across seven dashboards plus Owner behavior. |
| 5 | Operations and release owner | Verify isolated restore within RPO/RTO, monitoring alerts, quota, deployment health, SHA, migration parity and rollback. Complete authenticated read-only production acceptance where approved. | Explicit broad-launch decision. Independent approval before commercial activation or changes to Site Lock. Separate Phase 02.4 acceptance. |

P1 findings and evidence gates should close before broad rollout. P2 findings should be resolved or have an owner-approved disposition tied to the launch surface. The existing documentation gives historical SQL/browser evidence. The implementation plan calls for new evidence using synthetic fixtures only for writes.


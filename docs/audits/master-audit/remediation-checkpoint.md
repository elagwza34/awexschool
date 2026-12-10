# Controlled local implementation checkpoint

Authorized on 11 December 2026. Production remains read-only. Baseline d916ca9. Partially remediated working tree remains a candidate. Deployment, production SQL and commercial activation are outside local authorization.

| Finding | Status | Local implementation and evidence | Remaining |
| --- | --- | --- | --- |
| MA-01 | PENDING OWNER SQL | Submit action rejects archived work. Forward migration uses a row lock before insert and blocks direct privileged writes to archived assignments. Isolated database contract covers active, archived and restored assignments. | Full browser role acceptance and production parity. |
| MA-02, MA-04 | IMPLEMENTED | Staff can restore archived items. Learners can see scoped historical feedback. Parent cards have no management controls. Editing keeps the existing course association. | Verify archived history and role-specific control navigation in authenticated browsers. |
| MA-03 | IMPLEMENTED | Mutation results require a changed row. FK rejection returns a message pointing to archive. | Exercise overlapping updates and deletion in realistic fixtures. |
| MA-05, MA-08 | OPEN | Archive races are guarded in the database. Existing course and learner scoping remain in place. | Broader assignment authorization atomicity, explicit multi-role behavior, and stable assignment/review pagination. |
| MA-06, MA-13 | IMPLEMENTED | Admin structure upload has separate request headroom. The upload checks file signature and returns stable error codes. Proxy retains the 1 MiB default for other routes. | Browser and hosted proxy boundary verification. |
| MA-07 | OPEN | Tested observed Admin access and Student and legacy Owner route denials. The current proxy and admin-only settings differ from some Owner-aware pages and documentation. | Confirm intended legacy Owner policy before broadening access. |
| MA-09 | PENDING OWNER SQL | New migration limits submission updates to feedback and removes service-role DELETE. | Confirm production grants and all external consumers before applying. |
| MA-10–MA-12, MA-14–MA-15, MA-18 | BLOCKED | Historical evidence remains in the findings and verification report. | Current recovery, Site Lock rollout policy, authorized role states, production deployment metadata and migration ledger. CSP hardening needs dedicated provider/browser compatibility evidence. |
| MA-16, MA-21 | IMPLEMENTED | Reports use Cairo civil-day windows, completed sessions, roster-linked marks, explicit read errors, actual weekly totals and the remedial class foreign key. Cohort UI distinguishes an empty eligible population from zero percent. | Browser screenshot/behavior acceptance, production schema readback, and cross-dashboard metric reconciliation. |
| MA-17, MA-20 | IN PROGRESS | Report readers page sessions and child rows, and the reporting module no longer imports its administrative consumer. | Paging for admin list/KPI aggregate readers and admin conversation history. |
| MA-19 | VERIFIED LOCALLY | All 434 unit results passed. TypeScript and ESLint exited zero. ESLint retains 20 warnings. | Authenticated end-to-end coverage and remaining non-blocking lint backlog. |

The original Phase 02.4 requirements cover scoped academic, executive, finance and operations reporting, explicit incomplete data, filters/CSV/print, plus isolated and authenticated acceptance. Previous results cover earlier revisions. **Implementation readiness is partial, deployment readiness is NO-GO, and commercial launch remains NO-GO.**

See [Owner SQL handoff](owner-assignment-sql.md), [system and role map](system-map.md), [verification](verification.md) and [coverage tracker](coverage.csv).



The deployed Phase 02.4 RPC was not verified. The baseline definition excludes remedial sessions with their distinct ownership key. The local forward migration adds those rows through existing scope checks and awaits owner SQL and acceptance. [MA-26](findings.md#findings-added-during-remediation) records the required scoped design and regression evidence.

## Findings discovered during the candidate work

| Finding | Status | Evidence | Remaining |
| --- | --- | --- | --- |
| MA-22 | VERIFIED LOCALLY | Attendance data loaders use schema-declared joins. Admin loader fixture passes. | PostgREST and authenticated candidate browser verification. |
| MA-23 | OPEN | Audit event exists. Administrative correction helpers remain disconnected and reason is unpersisted. | Approved correction and reopening policy with audited actions. |
| MA-24 | OPEN | Directory readers have valid relationship paths and updated Cairo boundaries. | Align eligibility with frozen completed-session rosters and verify multi-group pagination. |
| MA-25 | IMPLEMENTED | Connected period and search controls to route parameters, and pagination links to stable reader ordering and database counts. | Authenticated browser acceptance, custom range UI, and multi-group directory reconciliation. |
| MA-26 | PENDING OWNER SQL | Role-scoped remedial reporting passed isolated SQL for regular, remedial and mixed windows and preserves the public contract. | Production parity, current recovery, owner SQL and authenticated Phase 02.4 acceptance. |
| MA-27 | OPEN | Type and database mark models disagree on excused. | Confirm supported marks before enabling administrative corrections. |


| MA-28 | IMPLEMENTED | Removed the duplicate Admin registry entry after a uniqueness assertion failed. | Authenticated account and permissions UI acceptance. |
| MA-29 | VERIFIED LOCALLY | Updated the two affected development-only dependencies within existing declared ranges. No production or direct dependency was changed. | npm audit reported zero advisories. Candidate build readback tracked separately. |




## Phase 02.4 follow-up

MA-26 has a local forward migration and SQL contract. The [owner SQL release package](production-sql/00_README.md) records execution order and compatibility. The Phase 02.4 deployment and commercial gates remain pending. The SQL Editor copies are checked against their canonical migration file hashes by the native runner.

See [remaining lint dispositions](lint-dispositions.md). Additional local fixes cover historical attendance links and canonical messaging permission/selection behavior. Current production messaging grants must be reconciled with the Owner-retirement history before release.


# Requirement completion matrix

This matrix distinguishes isolated automated verification, implementation and authenticated acceptance. Existing evidence is linked where the requirement was already covered.

| Requirement | Status | Evidence or outstanding work |
|---|---|---|
| Canonical Owner/Admin destination and shared navigation model | Completed and verified locally | Unit checks compare Owner and Admin destinations and model output. |
| Owner-only capabilities and preserved technical roles | Implemented but unverified live | Role guards and negative browser coverage are present. Authenticated Owner/Admin comparisons need the isolated runtime. |
| Unified administration homepage, actionable KPI links and sidebar | Partially implemented | Existing review queues, common grouped navigation and scoped settings. Dedicated operations and workload evidence remains open. |
| Manager dashboard and assigned escalations | Partially implemented | Existing scoped cards and status links. Team workload, team activity and screenshots remain open. |
| Manager Team workspace and workload views | Not implemented as a live workspace | Legacy fixture routes remain gated. Authoritative staff-to-manager scope and authenticated acceptance are still needed. |
| Customer Service dashboard and assigned-case activity | Partially implemented | Role-gated assigned case and keyset activity screens. Authenticated pagination, case actions and deep links remain open. |
| Support dashboard and technical queue | Partially implemented | Technical case assignment and scoped activity. Authenticated notification and resolution controls remain open. |
| Teacher dashboard and daily teaching actions | Partially implemented | Existing session, assignment and exam shortcuts. Assigned-record handoffs and authenticated role layout acceptance remain open. |
| Student dashboard and learning continuation | Partially implemented | Existing continuation route for active published enrollment. Fresh workflow acceptance remains open. |
| Parent dashboard and active learner context | Partially implemented | Linked courses/progress preserve a selected child. Assignments now accept the same selected child. Other Parent screens remain outside this shared selection. |
| Course, group, teacher and lesson handoffs | Partially implemented | Existing scoped live destinations. Additional selected-record cross-links remain open. |
| Schedule, sessions and attendance | Partially implemented | Attendance notices preserve scoped session context. Live calendar dates and Today use Cairo time. Calendar notice targeting remains open. |
| Assignment, submissions, grading and notification continuity | Implemented but unverified live | Assignment notice retains a validated ID; teacher submission notices open reviews; submission and feedback retain the selection. Guardian assignments intersect the selected learner with active linked students before reading enrollments. Role, course and learner predicates remain in effect. |
| Examination, attempt and results continuity | Partially implemented | Existing exam route and assessment workspace. Event-specific result links remain open. |
| Enrollment, subscription, payment and earnings continuity | Partially implemented | Existing authoritative Finance reads and exports. Per-record handoffs and finance integration acceptance remain open. |
| Support request, assignee and conversation | Partially implemented | Ticket notifications retain authorized ticket ID. Additional staff workflow links remain open. |
| Reporting and drill-down | Partially implemented | Existing role-scoped reports and aggregate drill-down. Source-record links remain open. |
| Notifications and Messages privacy | Partially implemented | Guest and deep-link regressions available. Authenticated Realtime, revocation and current role-wide verification blocked. |
| Secure Finance CSV, verified feedback and Cairo timestamps | Completed and verified locally | Unit coverage for escaping, numeric values, outcome guards, and Cairo timestamp handling. Commercial acceptance remains separate. |
| Arabic, responsive layout, and accessibility for all seven dashboards | Partially implemented | Guest/login/accessibility results are available. Populated all-role views and before/after screenshots remain blocked. |
| Interactive controls and CRUD persistence | Blocked for exhaustive acceptance | Prior production scenario evidence remains historical. Authentication and an isolated writable database are required for the current matrix. |
| Current production backup and isolated restoration | Blocked | Current archive unavailable. See [operational prerequisites](17_BACKUP_AND_OPERATIONAL_READINESS.md). |
| Storage headroom and receipt upload activation | Blocked | Capacity remains unverified; uploads stay disabled. |
| Commercial configuration | Blocked | No configured offers or methods. Activation requires approved operator configuration. |
| Paid infrastructure | Not applicable | No paid runtime or branch provisioned. |
| Production schema migration | Not applicable for this checkpoint | No migration required for the contextual navigation or test changes. |
| Deploy and run eight-role authenticated production acceptance | Blocked | Full regression and isolated authenticated release checks must pass. |

See [control acceptance](10_CONTROL_ACCEPTANCE_MATRIX.md), [regression](18_REGRESSION_RESULTS.md) and [production acceptance](19_PRODUCTION_ACCEPTANCE.md).

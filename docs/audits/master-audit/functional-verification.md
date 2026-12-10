# Functional and authorization matrix

This matrix records the strongest available evidence by workflow. "Open" means a current candidate journey or a required authorization boundary still lacks verification. The previous module map provides source locations and scope details.

| Workflow | Actors and required scope | UI, business rule and dependency | Evidence and disposition |
| --- | --- | --- | --- |
| Account lifecycle | Guest signup/recovery; account self-service; Admin lifecycle operations | Auth forms → Supabase Auth → profiles/account roles → role routing and suspension | Guest pages observed. Existing isolated lifecycle and last-Admin protection assertions passed. OTP, recovery and live revocation open. |
| Catalog and content | Guest published records; Teacher content scope; Admin publication | Stage/grade/subject → catalog → course → lessons/reader → progress | Catalog/enrollment unit lanes restored. Full role-based publishing and learning acceptance open. |
| Teacher onboarding | Applicant owns verification flow; Admin reviews; public profile after approval | Apply → intake/auth OTP → approval → account/profile and directory | Isolated teacher intake/Auth contracts passed. Live delivery and administrative acceptance open. |
| Regular groups and enrollment | Student and linked Parent; assigned Teacher; authorized Admin | Request/approve → group membership and enrollment → course/session eligibility → reports/chat | Seat reservations and safe deletion SQL contracts passed. Financial access and multi-learner browser journey open. |
| Remedial classes and sessions | Staff capability grants; assigned Teacher; enrolled Student; linked Parent limited to authorized reads | Class → assignment and members → schedule → roster → meetings, attendance and messaging | Isolated contracts passed, including class and session SQL. Current role browser and Realtime acceptance open. |
| Attendance | Admin/Owner current route checks; Teacher session scope; Student/Parent scoped reads | Session snapshot → marks/corrections → audited event → aggregate/report and CSV | Candidate weekly aggregate tests cover mixed cohorts and failed queries. Admin report/KPI share aggregation. Correction reason, staff/learner metrics reconciliation and full role testing open. |
| Assignments | Admin and assigned course Teacher manage; eligible Student submits; linked Parent sees feedback | Course → assignment lifecycle → submission and feedback → notifications/history | Candidate SQL and unit coverage includes archive guard and parent reads. Full concurrency, pagination, active-role authorization and browser journey open. |
| Exams and progress | Eligible Student attempts; authorized Teachers/staff manage and release | Publish → timed submission → scoring and release → dashboards | Isolated exam-core assertions passed. Current role UI, browser timing and notifications open. |
| Finance | Customer scope, staff permissions, Teacher statements and administrative reporting | Plan/order → postings → entitlement → learning access and CSV | Isolated finance-core assertions passed. Receipt quota, live commercial settings and recovery block commercial GO. |
| Chat and support | Thread/class members and scoped support staff | Thread or ticket → browser RPC → membership/ownership → attachment or message → unread state | Isolated message/remedial contracts passed. Current role browser, Storage object lifecycle, history and Realtime reconnect open. |
| Notifications and reporting | Account-scoped notices; staff and learner report scopes per feature | Database events → notification destination; scoped metrics → CSV/print | Historical Phase 02.4 acceptance and current isolated reporting SQL evidence. Current exports, filtering, dynamic access and deep links open. |
| Platform and providers | Admin integrations/settings; database authorizes meeting joins | Config → provider validation → session join RPC → approved Meet/Zoom URL | Manual link contracts passed in isolation. Production configuration, role acceptance, and automatic Zoom/Meet operation open. |

Role decisions that require product or owner confirmation remain open. The current proxy denies legacy Owner-only access to /admin while several server-side pages accept Owner and Admin. This audit does not grant broader rights. Manager, Support and Customer Service workspaces retain existing route and queue scope pending complete role acceptance. No separate Supervisor role was established in the dashboard registry.

## Release gates and scoring

Readiness is assessed on six binary evidence gates. Each gate requires complete evidence for the stated scope. Historical evidence and partial passes are recorded but do not earn a point.

| Gate | Local candidate | Live production |
| --- | --- | --- |
| Identified baseline and version | Local Git SHA identified, working tree candidate | Deployed SHA unverified |
| Static and unit verification | Type, lint and unit evidence tracked in verification | Deployed candidate gates unverified |
| Build and browser acceptance | Optimized build passed. Authenticated browser acceptance open | Guest-only evidence |
| Schema, RLS and lifecycle acceptance | Representative isolated contracts only | Production ledger and effective grants unavailable |
| Recovery and operational monitoring | Current production backup/restore and alert evidence unavailable | Current recovery and alert evidence unavailable |
| Phase 02.4 and commercial acceptance | Pending | Pending |

Deploy only after a reproducible optimized build, current recovery, exact migration parity, acceptable security findings and approved release verification. Retain the prior compatible Hostinger artifact and verify the rollback target SHA. Roll back the app artifact before changing database state. Confirm read-only role smoke and Site Lock after rollback. No deploy or rollback was performed.

Evidence scores: **local 1/6 at baseline and 2/6 on the candidate. Live remains 0/6**. The local candidate earns the baseline and static/unit points. Production has current guest availability and historical acceptance evidence, but none of the six full gates have current live evidence. These scores measure evidence completeness for release, not how much of the application is usable.


## Role-specific operational acceptance still due

| Role | Representative complete journey | Required denial or isolation |
| --- | --- | --- |
| Owner / Admin | Account lifecycle, curriculum publish, staff permissions, attendance report and assignment archive | Preserve last-Admin safeguards, verify legacy Owner behavior against policy and ensure general report scopes stay bounded. |
| Manager | Assign and follow work queues, view authorized operational reporting | No disclosure of unrelated staff cases, private messages or undelegated finance. |
| Customer Service | Handle assigned intake, communicate status and progress an eligible request | No access to technical support-only or unrelated learner records. |
| Support | Resolve assigned support tickets and verify message delivery | No private thread access through support role alone. |
| Teacher | Open assigned roster, mark attendance, review assignment and release allowed results | No other teacher's group or revoked assignment access. |
| Student | Enroll, open eligible course, join session, submit active work and review own records | No archived submissions, cross-student attempts or inaccessible join URLs. |
| Parent | Switch linked learner, see authorized attendance, progress and assignment feedback | No other family's records, no Student submission, no restricted class chat or join URLs. |

Rerun these journeys with approved synthetic identities and both positive and negative cases in a disposable Auth/Data API/Realtime environment. Read-only live acceptance needs dedicated approved browser states and a known deployment SHA. Commercial activation separately needs a validated recovery point, operational alerts, payment configuration and owner approval.


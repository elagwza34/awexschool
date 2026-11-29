# Master issue register

IDs are stable within this audit. Severity reflects business impact and confidence is explicit in the evidence. Source-derived findings do not imply a fresh mutation or penetration test.


## LS-001 Backup pipeline

- **Severity and classification** — P1, Integration gap
- **Affected roles** — All
- **Route** — Operations and recovery
- **Source and component** — [scripts/backup-production.ps1](../../scripts/backup-production.ps1), Backup pipeline
- **Current behavior** — Historical dump restores; no current validated recovery point.
- **Expected behavior** — Current encrypted backup plus verified isolated restoration within the stated objective.
- **Cause** — Certificate-verified pooler negotiation timed out in the previous run; provider backups unavailable at that checkpoint.
- **Evidence** — Restore rehearsal and provider observations in Phase 02.6. Scope gap confirmed by absence of newer recorded evidence.
- **Business impact** — A recent production incident may require reconstruction beyond the November 26 snapshot.
- **Recommendation** — Restore verified transport and repeat capture, archive verification, isolated restore and integrity reconciliation.
- **Dependencies** — Supabase pooler, backup manifest, Storage
- **Complexity and regression risk** — Medium, Low with an isolated target
- **Required tests** — Archive checksum, schema/data inventory, restore and RPO/RTO evidence.

## LS-002 OwnerPage

- **Severity and classification** — P2, Information architecture issue
- **Affected roles** — Owner
- **Route** — /owner, /admin
- **Source and component** — [src/app/(portals)/owner/page.tsx](../../src/app/%28portals%29/owner/page.tsx), OwnerPage
- **Current behavior** — Owner URL redirects to the shared Admin homepage.
- **Expected behavior** — An Owner landing page surfaces oversight, governance and recovery status.
- **Cause** — The entry handler directly redirects to /admin.
- **Evidence** — Static route definition and existing production acceptance.
- **Business impact** — Daily oversight competes with Admin workflow.
- **Recommendation** — Introduce a scoped executive landing using existing reporting and separately authorized operational summaries.
- **Dependencies** — Owner role, Admin controls, reports
- **Complexity and regression risk** — Medium, Medium
- **Required tests** — Owner/Admin navigation, scoped visibility and no private-message override.

## LS-003 PortalsLayout

- **Severity and classification** — P2, Information architecture issue
- **Affected roles** — All
- **Route** — Portal shell
- **Source and component** — [src/app/(portals)/layout.tsx](../../src/app/%28portals%29/layout.tsx), PortalsLayout
- **Current behavior** — Messages is rendered in the shared nav and in the active role strip.
- **Expected behavior** — One consistent entry into the inbox.
- **Cause** — Independent portal navigation compositions include the same URL.
- **Evidence** — Layout shared link plus dashboardLinks and LivePortalNavigation.
- **Business impact** — Duplicate mobile navigation and focus stops.
- **Recommendation** — Keep Messages with notifications and remove the duplicate from the role strip after approval.
- **Dependencies** — Role links, portal layout, legacy aliases
- **Complexity and regression risk** — Low, Medium
- **Required tests** — Eight roles at narrow and desktop widths with deep link and back-navigation checks.

## LS-004 dashboardLinks

- **Severity and classification** — P2, Information architecture issue
- **Affected roles** — Manager, Admin, Owner
- **Route** — /manager, /admin
- **Source and component** — [src/features/auth/dashboard-roles.ts](../../src/features/auth/dashboard-roles.ts), dashboardLinks
- **Current behavior** — Manager Team/Activity and several legacy Admin domains are absent from the primary strip. Their URLs redirect to section-unavailable, including when entering the route policy before its page handler.
- **Expected behavior** — Frequently used authorized destinations discoverable within their work domain.
- **Cause** — Manager filters staff sections to requests. Admin uses a short fixed list and secondary destinations.
- **Evidence** — Guest probes returned section-unavailable for Team, Activity, enrollments, users and curricula. The proxy applies the same allowlist before role-specific page execution. Several target components use preview data.
- **Business impact** — Operational staff leave their current task to find related areas.
- **Recommendation** — First map each proposed destination to an existing live equivalent or scoped implementation. Expose only verified authorized destinations. Keep preview targets gated.
- **Dependencies** — StaffWorkspace, Admin workspace, role guards
- **Complexity and regression risk** — Medium, Medium
- **Required tests** — Role visibility, keyboard focus, active states and nested route checks.

## LS-005 Notifications destination

- **Severity and classification** — P2, Integration gap
- **Affected roles** — Teacher, Student, Parent, staff
- **Route** — /notifications
- **Source and component** — [src/features/messaging/notifications.tsx](../../src/features/messaging/notifications.tsx), Notifications destination
- **Current behavior** — Many notices route to lists without selecting the source record; unknown events open Account.
- **Expected behavior** — Select the authorized source record when it exists, with explicit fallback.
- **Cause** — Destination resolver consumes source_id only for teacher application and support replies; thread selection uses thread_id.
- **Evidence** — Static resolver. Prior live acceptance covers message links only for this finding.
- **Business impact** — Alerts for sessions, grading and finance require a manual search.
- **Recommendation** — Add typed per-event route resolution using validated record IDs and tests for revoked/deleted records.
- **Dependencies** — Event producers, destination route scopes, existing thread helpers
- **Complexity and regression risk** — Medium, High
- **Required tests** — Mapping per event, cross-account denial, refresh, back, unavailable record fallback.

## LS-006 Transaction CSV

- **Severity and classification** — P1, Security risk
- **Affected roles** — Owner, Admin, Manager
- **Route** — /finance
- **Source and component** — [src/app/(portals)/finance/page.tsx](../../src/app/%28portals%29/finance/page.tsx), Transaction CSV
- **Current behavior** — Finance CSV joins unescaped cells, including course titles.
- **Expected behavior** — CSV preserves text and prevents interpretation of untrusted cells as formulas.
- **Cause** — Inline comma joining skips robust encoding and spreadsheet protection.
- **Evidence** — Static source trace of the download. Spreadsheet impact remains untested.
- **Business impact** — Malformed exports or unsafe interpretation by spreadsheet software.
- **Recommendation** — Use one tested finance CSV formatter with field quotation and safe text handling.
- **Dependencies** — finance_transactions RPC, finance export, course titles
- **Complexity and regression risk** — Low, Medium
- **Required tests** — Embedded delimiters and line breaks, Unicode, formula-like strings, unchanged amounts, scope.

## LS-007 TeacherCourses

- **Severity and classification** — P2, Integration gap
- **Affected roles** — Teacher, Admin, Student, Parent
- **Route** — Academic workspaces
- **Source and component** — [src/features/catalog/teacher-courses.tsx](../../src/features/catalog/teacher-courses.tsx), TeacherCourses
- **Current behavior** — Course links use public detail. Related workspaces have independent route/filter state.
- **Expected behavior** — Follow a scoped course, group or learner directly into the next task.
- **Cause** — List/card links lack a stable cross-workspace record context contract.
- **Evidence** — Course link at TeacherCourses and route map for groups, session, assignments and progress.
- **Business impact** — Routine work needs repeated searches.
- **Recommendation** — Add validated context links only when the destination can respect the identical record scope.
- **Dependencies** — Courses, groups, rosters, progress, assignment lists
- **Complexity and regression risk** — Medium, High
- **Required tests** — Entity link ownership, stale relationships, back/refresh and filter preservation.

## LS-008 OperationsOverview

- **Severity and classification** — P2, Security risk
- **Affected roles** — Manager
- **Route** — /manager
- **Source and component** — [src/features/dashboards/operations-overview.tsx](../../src/features/dashboards/operations-overview.tsx), OperationsOverview
- **Current behavior** — Manager receives three unscoped counts through the privileged client.
- **Expected behavior** — Approved platform aggregate or explicitly scoped workload metric.
- **Cause** — Application-level role check gates global exact counts without assignment constraints.
- **Evidence** — Static query and Manager entry point; policy approval for those aggregates remains unverified.
- **Business impact** — Potential excess operational visibility and metric mismatch with scoped work queue.
- **Recommendation** — Confirm approved scope, then use scoped aggregate RPC if necessary.
- **Dependencies** — ownerClient, Manager scoping, support and academic records
- **Complexity and regression risk** — Medium, High
- **Required tests** — Assignment correlation, role deactivation, multi-role and denial tests.

## LS-009 Date/time fields

- **Severity and classification** — P2, UI/UX improvement
- **Affected roles** — Teacher, Admin, Owner
- **Route** — /exam-management, /finance
- **Source and component** — [src/app/(portals)/exam-management/page.tsx](../../src/app/%28portals%29/exam-management/page.tsx), Date/time fields
- **Current behavior** — Exam scheduling asks for a raw ISO 8601 string with offset. Finance uses text for date-like mutation inputs.
- **Expected behavior** — Cairo-local date/time input with clear validation and explicit persisted timezone.
- **Cause** — Text fields expose transport formatting directly to users.
- **Evidence** — Exam schedule inputs and finance field.kind date branch.
- **Business impact** — Input errors and ambiguous local-time interpretation.
- **Recommendation** — Introduce accessible split date/time controls and normalize at the server boundary after approval.
- **Dependencies** — Exam dates and finance effective dates
- **Complexity and regression risk** — Medium, High
- **Required tests** — Arabic formatting, malformed input, DST transitions, server-side validation.

## LS-010 CustomerServiceWorkspace

- **Severity and classification** — P2, Performance opportunity
- **Affected roles** — Customer Service, Support
- **Route** — /customer-service/activity, /support/activity
- **Source and component** — [src/features/dashboards/customer-service-workspace.tsx](../../src/features/dashboards/customer-service-workspace.tsx), CustomerServiceWorkspace
- **Current behavior** — Activity query has no explicit application-side keyset range and matches entries against tickets after retrieval.
- **Expected behavior** — Stable server-side scoped pagination and bounded reads.
- **Cause** — Activity and tickets load separately; client-side presentation uses a nested membership scan on the server.
- **Evidence** — Static query; production cardinality/latency impact unmeasured.
- **Business impact** — History can be incomplete or expensive at higher traffic.
- **Recommendation** — Measure with realistic data, then use bounded accessible ticket predicates and deterministic pagination if confirmed.
- **Dependencies** — support_request_activity, service scope, ticket IDs
- **Complexity and regression risk** — Medium, Medium
- **Required tests** — No duplicates across pages, degraded loads, record scope and query budget.

## LS-011 FinancePage

- **Severity and classification** — P1, Business logic gap
- **Affected roles** — Owner, Admin, Customer Service, Student, Parent
- **Route** — /finance
- **Source and component** — [src/app/(portals)/finance/page.tsx](../../src/app/%28portals%29/finance/page.tsx), FinancePage
- **Current behavior** — Finance workflows are implemented with an operational configuration gate. Uploaded receipts remain disabled.
- **Expected behavior** — Approved offers and manual methods configured, accepted and reconciled prior to a paid launch.
- **Cause** — Commercial setup and verified Storage headroom are separate release dependencies.
- **Evidence** — Phase 02.3 acceptance and fresh read-only finance evidence below.
- **Business impact** — Commercial operation depends on approved operational setup.
- **Recommendation** — Verify policy, config, settlement workflow and capacity in release acceptance.
- **Dependencies** — Finance offers and methods, manual review handoff, private Storage
- **Complexity and regression risk** — Medium, High
- **Required tests** — Authorized manual method, entitlement, reversal and financial close run; keep unapproved workflows disabled.

## LS-012 MyCourses and legacy preview

- **Severity and classification** — P3, False positive
- **Affected roles** — Student, Parent
- **Route** — /student/subscriptions and MyCourses
- **Source and component** — [src/features/catalog/my-courses.tsx](../../src/features/catalog/my-courses.tsx), MyCourses and legacy preview
- **Current behavior** — Fixture imports exist; MyCourses falls back only in preview mode and the legacy subscription page is preview-gated.
- **Expected behavior** — Production values derive from real records.
- **Cause** — A static mock import alone does not demonstrate production rendering.
- **Evidence** — Preview conditional, liveDashboardPaths, the unconditional section-unavailable proxy branch and the fresh guest route probe.
- **Business impact** — Avoid misclassifying fixture-backed preview as production data contamination.
- **Recommendation** — Keep route gates and trace each other mock import independently.
- **Dependencies** — Preview environment contract, legacy PortalShell, finance
- **Complexity and regression risk** — Low, Medium
- **Required tests** — Production-environment smoke, authenticated route guard and unavailable-data check.

## LS-013 FinancePage feedback

- **Severity and classification** — P2, Confirmed defect
- **Affected roles** — All financial roles
- **Route** — /finance
- **Source and component** — [src/app/(portals)/finance/page.tsx](../../src/app/%28portals%29/finance/page.tsx), FinancePage feedback
- **Current behavior** — Status query parameter alone controls success feedback.
- **Expected behavior** — A successful backend operation supplies reliable user feedback.
- **Cause** — Render logic trusts status=saved and echoes record without tying it to an operation outcome.
- **Evidence** — Static conditional in FinancePage; no mutation needed to establish the render condition.
- **Business impact** — A stale or manually entered URL can imply a financial operation completed.
- **Recommendation** — Bind feedback to server-confirmed action state or verified scoped receipt.
- **Dependencies** — runFinance, redirect handling, status region
- **Complexity and regression risk** — Medium, Medium
- **Required tests** — Failure, refresh, manually entered status, concurrent action and authorized mutation success.

## LS-014 FinancePage clock

- **Severity and classification** — P2, Confirmed defect
- **Affected roles** — Owner, Admin, Manager
- **Route** — /finance
- **Source and component** — [src/app/(portals)/finance/page.tsx](../../src/app/%28portals%29/finance/page.tsx), FinancePage clock
- **Current behavior** — Unavailable report clock becomes Unix epoch; clock error is outside the shared error list.
- **Expected behavior** — Missing report clock blocks default range with a clear failure state.
- **Cause** — Nullish result is coerced to zero before creating the default date bounds.
- **Evidence** — Static data-flow and error condition.
- **Business impact** — Misleading empty finance report under dependent RPC outage.
- **Recommendation** — Treat clock failure as unavailable, validate dates and distinguish no data from failure.
- **Dependencies** — finance_report_clock, report RPCs and filters
- **Complexity and regression risk** — Low, Medium
- **Required tests** — Clock unavailable, explicit dates, timezone, empty range and normal report.

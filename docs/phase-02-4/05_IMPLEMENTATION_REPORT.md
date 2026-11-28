# Implementation report

The Windows Site Lock stress fixture now batches writes in groups of 64. Each stress scenario still creates 4,000 files and retains its concurrency assertions. Fixture creation has a separate budget from the 30-second contention deadline. Runtime Site Lock code was unchanged.

The reporting source inventory and permission requirements are documented. Reporting endpoints and interfaces remain pending.


## Reporting activity dashboard

The /reports portal displays live daily aggregates, equal-duration period comparisons, metric drill-down, and 50-row detail pages. The CSV download contains only the displayed, authorized report page and is UTF-8 encoded for spreadsheet compatibility. An empty report and a failed query have distinct states. Amounts remain exact signed minor-unit integer strings through SQL, rendering, and CSV.

The initial metrics cover registrations, enrollment creation, lesson completions, sessions, dated support cases, teacher applications, and finance ledger postings. The current implementation has a course-ID filter and uses Cairo dates. The extended metrics, dimensional filters, and individual record reports remain incomplete.

## Follow-up implementation

The pending RPC now supports group filters and counts present, late, absent, and unmarked attendance from completed-session frozen rosters. Guardian and learner attendance still requires current course and group entitlement checks. Net collections sum confirmed collection and signed refund postings. Operational reports include time to first recorded staff reply and first recorded resolution for cases created in the requested window. Events must occur within that window. Counts and elapsed seconds are exposed separately so the totals remain auditable.

The report page adds domain filtering and printing. The report route participates in the existing authenticated portal and login destination allowlists.

## Phase 02.4 completion

Added released attempt scores, pass and failure, score bands, assignment submission and due-cohort completion, learning progress, subscription lifecycle activity, and executive cohort metrics. The reports form supports teacher, grade, stage, subject, group, course, domain, and Cairo date filters. Dashboard links default academic roles to academic reports and service roles to operations. Administrative roles open the combined view. The chart, print, comparisons, and bounded CSV use scoped results.

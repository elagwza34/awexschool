# Data accuracy and source of truth

| Display | Authoritative source | Audit note |
|---|---|---|
| Admin account status, teacher and course counts | profiles, teacher_profiles and courses counters | Role-gated privileged reads, errors become unavailable. |
| Manager course, teacher and enrollment metrics | published courses, all teacher profiles, pending course enrollments | No assignment predicate. LS-008. |
| Teacher enrollment counts | Active and pending rows for assigned published courses | Counts enrollments; distinct person totals are a different metric. |
| Student and Parent enrollment counts | Scoped enrollment reads and linked learner data | Fixture fallback confirmed behind preview environment. |
| Attendance and progress | attendance history/frozen rosters and lesson_completions | Verify denominator and revocation for each persona with matched rows. |
| Exams and assignment performance | released results, attempts and assignment submissions | Draft/withheld results have separate state. |
| Orders, entitlement, earnings and totals | Finance RPCs and ledger postings by report period | Clock errors can fall back to epoch. LS-014. |
| Operational cases | Scoped support requests and activity | Bounded activity pagination and completeness require follow-up. |
| Unread and notifications | Message/read RPCs and in_app_notifications read_at | Previous live Realtime and refresh evidence passed. |
| Reports | Role-scoped reporting RPC plus typed totals, comparisons and CSV | Page CSV exports visible rows. Reconcile representative ratios against SQL. |

Fixtures appearing in the source dependency graph need branch-level review. The preview evidence exercises unavailable data without fictional catalog results. Neither catalog counts nor tests prove every dashboard metric equals production source rows.

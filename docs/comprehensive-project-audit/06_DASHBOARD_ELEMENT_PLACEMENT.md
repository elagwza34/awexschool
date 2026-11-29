# Dashboard element placement

| Current location and behavior | Proposed location and grouping | Reason and affected role | Dependencies and change risk |
|---|---|---|---|
| Owner opens Admin overview with role cards and Owner links | Owner first-page decisions and system health, with an Admin workspace shortcut | Governance and delegation are Owner tasks | Reports and platform settings. Medium. |
| Admin sees summary and role cards before working queues | Put teacher applications, enrollments and group requests into one action area | Admin can act on approvals from one place | Existing role-specific queries. Medium. |
| Manager sees global counts while Team and Activity are separate routes | Assigned escalations and team activity at top, global metrics later if permitted | Manager operational responsibility | Management scope review before grouping. High. |
| Case statuses live in service list cards and overview shows totals | Customer Service and Support home should lead with authorized open work, followed by counts | Reduces queue discovery time | Ticket scope and status handlers. Medium. |
| Teacher opens course counts first, then reaches sessions and grading through separate destinations | Lead with upcoming session and grading work, group related destinations under delivery and assessment | Teacher daily execution | Assigned scope and frozen roster. Medium. |
| Student begins with enrollments and course list | Show Continue learning and deadlines before enrollment status and discovery | Fast path into daily learning | Enrollment and lesson progress authority. Medium. |
| Parent begins with shared course summary | Place learner selection before all child-dependent summaries | Avoid mixing siblings and preserve scope | Active guardian link, sibling isolation. High. |
| Messages in role strip and shared utility row | Shared utility cluster beside notifications | One predictable action for eight roles | Keep legacy redirects and deep links. Medium. |
| Scheduling dates rendered as raw ISO text in some forms | Cairo-local controls within scheduling and finance forms | Avoid date conversion burden | Server normalization and DST. High. |

See [issue register](22_MASTER_ISSUE_REGISTER.md) and [home layouts](07_PROPOSED_DASHBOARD_LAYOUTS.md). Recommendations require approval.

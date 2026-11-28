# Metric definitions

This source inventory is a starting point. Production metric results have yet to be verified.

| Domain | Authoritative sources | Calculation boundary |
| --- | --- | --- |
| Accounts and growth | profiles, account_roles | Count distinct accounts. Use profile creation for account growth and a recorded role grant date for role growth only where available. |
| Enrollment and sessions | course_enrollments, learning_groups, class_sessions | Use enrollment and session lifecycle states. Treat cancellation separately. |
| Attendance | session_roster_entries, session_attendance | Use the frozen roster and recorded marks. Keep unmarked attendance visible. |
| Learning progress | lesson_completions, lessons, course_units | Count distinct completion records against eligible lessons for the same learner and course. |
| Assignments and exams | course_assignments, course_assignment_submissions, academic schema | Use actual submissions and released results. Report missing submissions and missing scores independently. |
| Finance | finance orders, claims, entitlements, postings, earnings, payouts, expenses | Use integer minor units and existing scoped finance reports. Separate confirmed collections, recognized revenue, and liabilities. |
| Operations | support_requests, support_replies, support_request_activity, teacher_applications, class_sessions, course_enrollments | Calculate intervals only where both authoritative timestamps exist. |

## Final analytics definitions

- Exam submission counts use submission timestamps. Result counts, pass rates, averages, and score bands use the latest published revision per attempt and its release timestamp. Score values are normalized to integer basis points before aggregation. The bands describe observations and do not set pass thresholds.
- Assignment due cohorts use current active course enrollments created before the Cairo due-day boundary. On-time submission occurs before the next local midnight. Submission activity is separately counted by the recorded submission time.
- Learning progress compares completions recorded by the period cutoff against current course content and current scoped enrollments created before the cutoff. Historical curriculum changes can affect the denominator.
- Subscription reports use order creation, explicit renewal references, recorded cancellations, entitlement starts, and elapsed grace expiry. Revoked entitlements are excluded from natural expiry when revocation preceded expiry.
- Executive registration cohorts use account creation dates and current roles or statuses. The role totals are not role-grant history. Groups are counted by creation date.
- Financial series retain minor units. Equal-length previous periods use the same scope and filters.

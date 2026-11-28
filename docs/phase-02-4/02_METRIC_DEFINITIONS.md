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

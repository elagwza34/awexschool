# Feature connectivity matrix

| Origin | Destination | Authoritative source |
|---|---|---|
| Manager status summary | Manager requests by status | session-scoped support_requests, escalated_manager_id |
| Parent courses | Parent progress for the same student | Active guardian links, scoped enrollments and read_lesson_progress |
| Parent progress | Parent courses for the same student | Same positive guardian scope check |
| Student continuation | Published lesson route | Active enrollment and published course, plus destination authorization |
| Teacher daily actions | Sessions, assignments and assessment management | Existing role-scoped destinations |
| Attendance notice | Role attendance for a specific session | In-app notification source_id combined with existing frozen-roster/learner scope |
| Finance report | Scoped transaction CSV | finance_transactions RPC and server-rendered result |

Course/group/student handoffs outside these flows remain open. Keep cross-record queries bounded by the destination's existing authorization predicates.

Assignment notices retain the originating assignment ID and link to teacher Reviews or the learner assignment workspace. Parent progress and courses link to assignments for the active selected learner. The assignment scope filters the student before reading enrollments. Calendar data converts authoritative timestamps to Cairo time for display and initializes Today using the same timezone.

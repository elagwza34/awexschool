# Architecture discovery

Production baseline is `2b010e6`. Remote main matches that commit and the linked production ledger has 28 entries, including both messaging migrations. The local checkout has existing edits. Future implementation should use an isolated checkout of the deployed commit.

| Existing area | Verified behavior and reuse |
| --- | --- |
| Assignments and submissions | The live workspace has course-scoped assignments, a due date, one response per student and feedback. Its server actions use a privileged client after app-level checks. The production tables have RLS enabled and authenticated table-level SELECT and INSERT are denied. Reuse navigation and Arabic UI patterns. Timed attempts and grading need a separate authorization model. |
| Courses and lessons | Published course and lesson structures already exist. Bind examination versions to courses. Treat lesson completion as a separate source for learning progress. |
| Teacher scope | Existing progress and assignment logic recognize the course teacher and teachers assigned to active learning groups. Examination permission checks must distinguish a specific group assignment from course-wide authority. |
| Enrollments and groups | Resolved eligibility uses active `course_enrollments.student_id`. Group exams also need current group membership. Requester identity and unresolved legacy enrollments do not establish student eligibility. |
| Guardians and progress | Production progress reads use active student identity and current `guardian_links`. Reuse this relationship for released results. |
| Notifications | Production has recipient-scoped in-app notifications and private Realtime refresh signals. Reuse the existing event helper and idempotency keys. |
| Exams | Production catalog inspection found no exam, quiz, or assessment tables. Repository references include lesson and preview content. No persistent question bank, attempt, grading, or result workflow was found. |

Discovery used repository inspection and read-only production catalog queries.

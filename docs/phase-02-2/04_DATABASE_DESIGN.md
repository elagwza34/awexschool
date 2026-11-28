# Proposed database design

Add an incremental examination schema alongside assignments. Reuse courses, active learning groups, resolved enrollments, guardians, and the existing notification subsystem.

- Store question banks and editable drafts separately from immutable published exam versions. A version contains question order, instructions, scoring totals, and threshold.
- Store answer keys and rubrics separately in a non-exposed schema. Return only safe question projections to authorized student attempts.
- Store course or group scope and schedule revisions. Persist the exact version, immutable student ID, database start time, and effective deadline on each attempt.
- Keep one answer row per attempt and question with a sequence check to prevent an older autosave overwriting a newer response. Use a uniqueness constraint and transaction lock for concurrent start and submit requests.
- Record grades and publications as revisions. Keep the original answer sheet, grading actor and timestamps, correction reasons, and released history.
- Derive reports from actual eligible rosters, finalized attempts, and released results. Prepare additive indexes for scope, due attempts, results, and notification deduplication.
- Reuse the existing notification helper and Cron capability. Cover publication, upcoming exams, schedule changes, submissions, releases, and published feedback. Use idempotent jobs for reminders and overdue finalization.

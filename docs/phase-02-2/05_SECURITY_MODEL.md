# Proposed security model

Use authenticated RPCs with server-derived JWT identity, current role and scope checks, explicit grants, RLS, and a fixed search path for elevated helpers. Avoid widening the assignment service-role pattern. Authorize student payloads and grading payloads separately.

Begin, save, submit, auto-finalize, and grade use transactional checks. Deadline comparisons use the database clock even if the finalizer job is late. Autosave acknowledges a revision number so reconnecting clients can reconcile without sending stale edits. Submission is idempotent and cannot alter finalized answers. Expose no correct-option flags, scoring keys, rubric internals, answer-derived scoring hints, or draft scores in student or guardian queries. Recheck guardian and role grants on every read.

Test anonymous users, stale roles and relationships, unrelated students and staff, concurrent starts and submissions, deadline boundary behavior, draft and released result isolation, corrections, reports, and private realtime refresh behavior. Preserve existing production records and all currently disabled capabilities.

# Course management

The existing admin catalog action validates the selected grade and subject and publishes directly as owner/admin. Enrollment review is a separate operation. Existing schema has courses, course units and lessons. Production storage only has the private finance receipts bucket.

Teacher draft authoring, review submission, reviewer history, rejection reasons, notifications, cover uploads, and preservation of the current public revision during review remain open. Keep existing course IDs and enrollments. Design reviewable revisions and a dedicated image bucket with MIME and size constraints, owner-scoped writes and approved delivery before exposing the editor.

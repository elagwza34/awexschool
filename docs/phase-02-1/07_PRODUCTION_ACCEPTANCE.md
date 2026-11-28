# Phase 02.1 production acceptance

Production deployed commit `2b010e68cf57ddee675a5ab406912aecfa7534f2` on 2026-11-28. Hostinger reported build `01a22234-57b1-705a-96c7-45a234c98cd9` completed successfully. The live site served the configured Supabase WebSocket origin in CSP.

Migrations `20261128150000_messaging.sql` and `20261128150100_messaging_reminders.sql` committed in a transaction with preflight checks. The production ledger now contains 28 entries. Counts for existing chat, account, academic, and support records matched inside the transaction. Readback verified RLS, execution grants, the Realtime policy, and a successful reminder job run.

| Workflow | Result | Evidence |
| --- | --- | --- |
| Role entry and guest protection | PASS | Ten dedicated accounts opened the live inbox across all eight roles. Guests received HTTP 401 at the homepage, inbox, and notifications. Login returned HTTP 200. |
| Academic messaging and Realtime | PASS | A student's new message appeared in the assigned teacher's open browser, survived reload, and matched a single production record. An authorized parent opened a separate thread with the teacher. |
| Active groups and private isolation | PASS | The authorized student sent a group message. Six unrelated role or account contexts could neither open the tested student–teacher thread nor read the text. |
| Administration conversations | PASS | Owner saw the unassigned case metadata without seeing its contents. The assigned Admin gained access after assignment. |
| Customer support | PASS | A dedicated student created a support request. Assigned Customer Service replied and the requester received it live. Unrelated Support remained blocked. SQL confirmed the reply persisted. |
| Announcements and notification state | PASS | Admin targeted one dedicated user. The unrelated student received no matching record. The recipient's mark-as-read persisted in production. Role, group, and grade targeting passed in isolation to avoid notifying production customers during testing. |
| Revocation and Realtime subscription isolation | PASS | The isolated GitHub Actions stack used real Supabase Auth and WebSockets. An unrelated private topic subscription was denied, and an enrollment revocation denied subsequent access and sending. [Workflow run](https://github.com/elagwza34/awexschool/actions/runs/46146279942) |
| Fixture cleanup | PASS | Ten dedicated accounts were disabled and banned again. The QA course returned to draft and its group was deactivated. The synthetic support ticket was resolved. Four QA messages, one support reply, and one read announcement remained as labeled history. A fresh browser confirmed the retired student could no longer obtain a session. |

No paid Supabase branch was created. The approved production backup waiver remains applicable. PITR is disabled and production restore capability remains unverified. Attachments, voice, video, external notifications, and payment workflows remain disabled.

# Proposed database design

Reuse the three chat tables. Add an explicit conversation kind and constrained references for academic pairs and administration cases after schema preflight. Keep group authorization tied to the existing group relationship. Reuse support requests and replies as the authoritative ticket history. Keep ticket authorization in the existing workflow and add only verified requester or assigned-staff entry points.

Send via a narrowly granted authenticated RPC. Derive the sender from `auth.uid()`. Validate text, recheck the current relationship inside the transaction, and deduplicate retries with a caller-generated request ID unique to the sender and thread. Store a monotonic read cursor per user and thread. Page history with a stable timestamp and ID cursor. Scope conversation search and unread totals through the same authorization predicates.

Add a recipient-owned notification table with event type, source reference, timestamp, read timestamp, and a unique recipient/event key. Resolve recipients inside trusted database operations at each authoritative event. Apply current destination permissions when listing and following notifications. Use approved audience targeting for announcements, and an idempotent scheduled worker for reminders after a reminder lead time is chosen. Preserve existing event transactions and constrain notification destinations to known route types.

Implement in-app feeds for messages, enrollment decisions, assignment publication/submission, session reminders and changes, attendance, teacher application status, service replies, and announcements. Email, push, attachments, voice, video, and payments are outside scope.

## Implementation details

The first migration extends chat threads with scoped academic and administration references, uses existing participant rows for read cursors, and stores support replies in the existing ticket tables. Academic scope includes direct course teacher assignments and current teacher assignments to an active group bound to the course enrollment. Approval for the communication relationships is recorded in the matrix. The UI uses stable timestamp/UUID cursors for history.

The second migration uses Supabase Cron. The local database exercises the reminder function and its duplicate protection. Hosted scheduling and runtime delivery require separate acceptance evidence. [Supabase Cron installation](https://supabase.com/docs/guides/cron/install)

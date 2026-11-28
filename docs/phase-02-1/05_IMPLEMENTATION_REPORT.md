# Implementation report

The approved eight-role matrix is recorded in [communication permissions](02_COMMUNICATION_PERMISSIONS.md).

- Added incremental migration `20261128150000_messaging.sql` for academic, group, and assigned administration conversations. It reuses existing chat tables and support tickets. The former direct-chat action stays closed.
- Added authenticated inbox and notification routes, an Arabic RTL layout, notification dropdown and counts, message history and cursor pagination, conversation search, case assignment, and targeted announcements.
- Notification triggers cover approved learning and service events. Migration `20261128150100_messaging_reminders.sql` schedules a five-minute job to notify eligible roster participants when a session is within one hour. The one-hour window is the implementation default.
- Read and write permissions use current accounts, roles, enrollments, guardian links, groups, and operational assignments. Sender identity and recipient targeting are server controlled. Transactional retry keys and rate limits protect messaging and announcements.
- Realtime uses a private, user-scoped refresh channel and authorized refetches. Browser CSP allows HTTP and WebSocket traffic only to the configured Supabase origin alongside existing allowed origins.

Both migrations were applied and commit `2b010e6` is live. See [production acceptance](07_PRODUCTION_ACCEPTANCE.md) for evidence. Attachments, voice, video, external notifications, and payments remain disabled.

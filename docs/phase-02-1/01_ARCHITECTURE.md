# Architecture discovery

Baseline is production commit `b6b0068`. Discovery used repository inspection and read-only production catalog queries.

- Production has `public.chat_threads`, `chat_participants`, and `chat_messages`, each with RLS enabled and zero rows at inspection. Threads have a group reference, participants associate users with threads, and messages store a sender, body, attachment key, and timestamp.
- Effective authenticated access is SELECT only. RLS checks the current active profile and active learning group. Access requires the assigned teacher with an active teacher role or a current group member with a student role. Participant reads are limited to the caller's own memberships. The message INSERT policy exists but the authenticated table grant is absent.
- The direct-chat server action fails closed, the historical `send_direct_chat` RPC is absent in production, and the attachment endpoint returns 404. Production has no chat-named Storage bucket.
- Student and Teacher each have two chat routes. Parent has administration chat and Admin has one chat route. Their shared production component renders an unavailable message. The fixture workspace has preview-only conversation data and separate group-chat role logic. Owner, Manager, Customer Service, and Support have no live chat route. Existing ticket routes and actions serve authorized staff.
- The support tables persist requests, replies, and activity with dedicated assignment and update RPCs. Reuse that history for ticket conversations. Verify a safe requester-specific read path before exposing ticket history to requesters.
- The local Supabase config enables Realtime. The production `supabase_realtime` publication has zero tables. No public notification table or corresponding app notification subsystem was found. Hosted Broadcast settings and runtime subscription behavior remain unverified.

See [proposed permissions](02_COMMUNICATION_PERMISSIONS.md) and [database design](03_DATABASE_DESIGN.md).

The results above describe the starting production checkpoint. The incremental changes and live validation are recorded in the [implementation report](05_IMPLEMENTATION_REPORT.md) and [production acceptance](07_PRODUCTION_ACCEPTANCE.md).

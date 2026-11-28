# Proposed security model

Each read and write uses the JWT subject and current active account state. Evaluate roles and source relationships from database records. Use RLS and explicit grants. Retain revoked direct table writes and restrict elevated helpers to a fixed search path and narrowly scoped callers. Render text as text. Enforce message limits and a shared database rate limiter transactionally so concurrent calls cannot bypass the limit or deduplication.

Prefer private user-scoped Realtime topics that carry a generic refresh signal. Deliver content only via an authorized read and refetch on reconnect, token change, and foreground return. Topic credentials must match the current user, and stale subscriptions must reveal no conversation identifiers or message content after membership revocation. Verify hosted Realtime settings before deployment. [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

Notifications must be individually scoped by recipient and cannot restore access to revoked resources. Keep sensitive content out of routing parameters, logging, and event hints. Keep attachments blocked. Test anonymous access, forged identifiers, cross-role access, stale membership, and repeated or concurrent writes.

The deployed configuration was inspected before migration. Production exposes `realtime.send(jsonb,text,text,boolean)` and `realtime.topic()`. The Realtime messages table has a topic column and no existing RLS policies. The candidate policy checks the actual row topic, current subscription topic, and session subject. The local database tests cover these predicates with a local Realtime fixture. Hosted WebSocket delivery and authorization remain a separate release gate.

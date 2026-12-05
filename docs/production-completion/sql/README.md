# Owner SQL handoff

Production project ref is `ttldhvtrhsaiqxddcdwa`. Open **Supabase Dashboard → select this project → SQL Editor → New query**. Run [owner-preflight.sql](owner-preflight.sql), [rollout-state.sql](rollout-state.sql), and [chat-baseline.sql](chat-baseline.sql) before migration 1. The target relation, target routine, ledger, and missing dependency arrays must be empty. The notification helper must have one default argument. After migration 1, the preflight will show its objects as present and the ledger may still be empty. On 4 December 2026, both missing-prerequisite arrays were empty, the existing chat constraint was validated, the finance gate was present, and all three feature markers were absent.

Use the full canonical file linked in each row. For the third file, use the corrected workspace copy containing `finance.access_allowed(p_user,g.course_id,g.id)`. The original deployed Git commit contains the older pending file.

| Order | Executable SQL | Impact and recovery considerations |
|---|---|---|
| 1 | [20261201120000_remedial_classes.sql](../../../supabase/migrations/20261201120000_remedial_classes.sql) | Adds classes, memberships, delegated permissions, activity, RLS and RPCs. Existing data is untouched. Keep the new tables during a frontend rollback. |
| 2 | [20261201121000_manual_session_meetings.sql](../../../supabase/migrations/20261201121000_manual_session_meetings.sql) | Adds private links and session RPCs using the existing group/session checks. Standard session saves without a link continue to use the existing RPC. Keep saved links during rollback. |
| 3 | [20261201122000_remedial_messaging.sql](../../../supabase/migrations/20261201122000_remedial_messaging.sql) | Adds a nullable reference, extends the validated existing constraint and replaces three messaging functions. Preserves the existing group finance predicate. Constraint replacement takes a lock, so use a quiet window and keep the prior three production definitions and grants in the owner’s restricted backup. |

Before execution, confirm the preflight again and retain a recovery point. Review the third migration against the current production definitions because it uses `CREATE OR REPLACE FUNCTION`. Paste each approved file into its own new query and execute it manually in order. Each file contains its own transaction and is non-idempotent. The current Hostinger build already calls these RPCs. Applying the SQL can enable the corresponding production features immediately, before any Git deployment. If a file fails, stop and report its output. A later failure can leave earlier files committed. Never rerun earlier successful files to resume.

## Sequential verification

| Gate | Read-only SQL | Expected result |
|---|---|---|
| After migration 1 | [verify-01-remedial-classes.sql](verify-01-remedial-classes.sql) | Four RLS-enabled relations, each with its scoped SELECT policy. Authenticated SELECT only and anonymous access denied. Valid foreign keys and partial unique index for current membership. All nine routines present with an empty search path. Six public RPCs permit authenticated execution only among the checked roles. |
| After migration 2 | [verify-02-manual-session-meetings.sql](verify-02-manual-session-meetings.sql) | RLS enabled on the private table. Direct SELECT and writes denied to clients. Valid session key, foreign key and join URL check. Both RPCs present, authenticated-only among the checked roles, with an empty search path. |
| After migration 3 | [verify-03-remedial-messaging.sql](verify-03-remedial-messaging.sql) | Valid expanded chat scope, remedial class foreign key, partial unique index and enabled activity trigger. Both the existing finance gate and remedial membership helper are present. Anonymous RPC execution remains denied. The new open RPC permits authenticated users, while internal remedial helpers deny direct execution. |

Run one migration in a fresh SQL Editor tab and send its result for read-only verification. Advance only after that verification passes. Migration 3 intentionally changes the shared chat constraint and three messaging routines. Its scope leaves existing chat RLS, finance rules, Auth, and billing objects intact. Migrations 1 and 2 add new objects with foreign keys to existing tables. No migration backfills, updates, or deletes pre-existing application rows.

If regression occurs, restore service with the retained compatible app build where possible. Keep newly stored records. For a chat regression, the owner should first capture any new remedial rows and restore the prior function definitions in a reviewed transaction if temporarily disabling remedial chat is acceptable. Reinstating the old scope constraint requires a separate data plan once remedial threads exist. Dropping the added objects or restoring a whole backup can lose new records. Use neither as a routine rollback.

Keep the migration ledger unchanged during this rollout. Manual SQL Editor execution can leave successful changes absent from the ledger. Reconcile separately after recording exact applied file hashes, schema, grants and policy readback. Skip both teacher intake files because their live objects already exist.

## Production messaging baseline

[chat-baseline.sql](chat-baseline.sql) returned these body fingerprints on 4 December 2026. Each matched the corresponding repository baseline. Each routine is SECURITY DEFINER with an empty search path.

| Routine | Expected before applying the messaging migration |
|---|---|
| `liveschool_internal.messaging_member` | `161a480928dc03f89d4b0220cc0512e0` |
| `public.messaging_thread_list` | `74f8f277e7a56d4728b08bd3604f3afa` |
| `public.send_message` | `dfea05e3d58d4f961c7cf90b7b2c2319` |

If any fingerprint changes before execution, pause migration 3 for renewed definition and permission review.

# LiveSchool UX Remediation — Owner-Executed SQL Handoff

## SQL status

No new SQL migrations or schema changes were created in this UX remediation. All database objects used by the remediated features already exist in the production schema via the following applied migrations:

| Migration | Description |
|---|---|
| `20261201120000_remedial_classes.sql` | Remedial classes, memberships, permissions, activity; RLS; RPCs |
| `20261201121000_manual_session_meetings.sql` | Session meetings (Google Meet / Zoom links) |
| `20261201122000_remedial_messaging.sql` | Remedial chat threads, messaging RPCs, notification trigger |
| `20261205120000_remedial_sessions.sql` | Remedial sessions, roster snapshots, attendance |
| `20261123140000_fix_chat_rls_participant_check.sql` | Compatibility no-op (superseded by unified reconciliation) |

## Production project reference
Project ref: `ttldhvtrhsaiqxddcdwa` (per `docs/production-completion/sql/README.md`)

## Owner preflight verification
Before any production deployment, the owner should run the following read-only checks in Supabase SQL Editor:

1. `docs/production-completion/sql/owner-preflight.sql` — verify preconditions empty
2. `docs/production-completion/sql/rollout-state.sql` — verify rollout state
3. `docs/production-completion/sql/chat-baseline.sql` — verify chat routine fingerprints match baseline

## SQL handoff required
None. No new migrations, no schema changes, no data modifications. All changes are frontend-only (TypeScript/React).

## If a rollback is needed
Frontend-only rollback: redeploy the previous committed build. No database rollback required because no schema or data was changed.

## P0 authorization incident blocker
The unresolved student privilege-escalation incident remains a production deployment blocker. The files `fix_chat.py` and `docs/production-completion/sql/p0-test-student-postflight.sql` referenced in audit documentation were not found in the repository. No production deployment should proceed until the P0 incident is reviewed and resolved.

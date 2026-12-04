# Remedial sessions and attendance

## Architecture

A session belongs to exactly one learning group or remedial class. The new relationship is an indexed foreign key on `class_sessions`. A learning-group bridge would mirror enrollment and could expose data through ordinary group workflows. Separate session tables would duplicate attendance, roster and meeting rules. Existing group sessions retain their IDs, group IDs and attendance records.

The creation RPC derives the assigned teacher, locks the class and serializes with ordinary group scheduling. It validates Cairo class dates and teacher/class conflicts. Staff require the existing schedule grant, with owner access supplied by the existing permission helper. Rescheduling retains the frozen roster and an omitted meeting link retains its previous value. Cancellation is limited to sessions that have not started. Completion is available after the session ends. A session with a changed teacher assignment must be cancelled and recreated before it starts.

The shared roster trigger captures current active remedial students. Attendance writes require the assigned session teacher, continued class assignment, the frozen roster and membership effective at the session start. The existing unique key and audit correction path remain in use. The existing parent guard for linked children still applies. The shared manual join RPC retains its ordinary group branch and requires an active class and eligible current remedial membership or assigned teacher. Parent meeting access remains denied. Class sessions appear on the remedial detail view. The ordinary calendar remains group-only. Existing chat SQL and finance routines are unchanged. Group-based compensation and group activity reports continue to use group sessions.

## Owner handoff history

The owner applied this migration and production readback passed. The steps below document that rollout. See [release readback](16_REMEDIAL_RELEASE_READBACK.md) for current release status.

1. Run [preflight](sql/remedial-sessions-preflight.sql) and the [dependency inventory](sql/remedial-session-dependencies.sql). Both preflight booleans and the roster trigger flag must be true, and the missing dependency array must be empty. The read-only production run found three group sessions and one attendance record. All seven replaced routine bodies matched the checked-in baselines on 5 December 2026.
2. Once the isolated release gate is accepted, take a recovery point and retain definitions and grants for the seven replaced routines, the session trigger, policies and constraints. Use a quiet window. Open the correct project, `ttldhvtrhsaiqxddcdwa`, in Supabase SQL Editor and run the complete [20261205120000_remedial_sessions.sql](../../supabase/migrations/20261205120000_remedial_sessions.sql) file alone. It is transactional, non-idempotent, and has a five-second lock timeout. The table lock and owner-constraint scan can temporarily block session traffic. No existing rows are backfilled.
3. Run the [postflight](sql/remedial-sessions-postflight.sql). Confirm zero invalid owners, valid foreign key, owner constraint and index, RLS enabled, and authenticated-only schedule RPC execution among the listed roles. Compare group and attendance counts with the preflight, allowing for approved concurrent activity. Send the SQL Editor result for independent read-only verification. The three earlier migrations remain installed and should be skipped.
4. Deploy only after production readback, authenticated browser verification and explicit approval. Use the verified commit on Hostinger and confirm the deployed SHA. A push to the deployment branch triggers its configured auto-deploy.

For app rollback, restore the retained prior app build, restricting any new remedial schedule writes if needed. Keep the schema and records. Restoring the previous database definitions and reinstating the non-null group constraint is only straightforward before remedial rows exist. After use, reverting the constraint requires an owner-reviewed preservation plan for sessions, their rosters, meeting links and attendance. Never delete those histories to restore the old schema.

## Scope still open

Four legacy browser tests use preview fixtures. A disposable local Supabase Auth environment and dedicated admin, teacher, student and guardian fixtures are required to replace them with real browser journeys. The isolated PostgreSQL contracts exercise JWT role context and persistence without touching production users. Production read-only browser coverage is guest-only.

# Remedial session release readback

The owner-applied migration passed read-only production verification for project `ttldhvtrhsaiqxddcdwa`. The database has three group sessions, three corresponding roster snapshots, one attendance row, zero orphaned attendance rows and zero invalid session owners. The owner constraint, foreign key, partial schedule index, active consistency trigger and scoped session policies are present.

All nine function bodies match the reviewed migration after normalization. They remain SECURITY DEFINER with an empty search path. The schedule RPC grants authenticated execution, then requires an active owner or an eligible active staff role with an explicit schedule grant. The separate create/edit grant protects remedial classes. Teachers receive neither permission through assignment. The ordinary scheduling RPC excludes remedial sessions from its edit path. The finance group-chat predicate remains present.

The migration version is absent from the ledger, consistent with the reported SQL Editor execution. Do not reapply it or reconcile the ledger as part of this app release.

The authenticated Playwright runner requires explicitly allowlisted credentials for a disposable loopback Supabase Auth instance. Port 54321 has no listener and the runner stopped at its configuration guard. The four legacy preview specs remain open and no production accounts were modified. Two read-only production guest browser tests passed. See the [migration handoff](15_REMEDIAL_SESSION_INTEGRATION.md) for deployment and recovery details.

Current recommendation: **NO-GO for deployment pending authenticated role journeys and explicit release approval**. Verify Hostinger retains the prior build before any authorized deploy. A rollback restores that app build while retaining the installed database schema and records.

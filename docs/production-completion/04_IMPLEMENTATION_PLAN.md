# Implementation sequence

1. Preserve existing applicant Auth. Design atomic review reason, history and notification changes with a versioned RPC compatible with the current client.
2. Build teacher course drafts and revision review against existing catalog tables. Keep the published version independent. Design and test a scoped cover bucket before enabling uploads.
3. Verify owner-applied remedial, manual meeting and messaging SQL. Add remedial session and attendance integration as a separate batch.
4. Configure provider authorization after selecting approved Google Workspace and Zoom accounts. Test manual and provider-managed meetings independently.
5. Run role-specific chat, notification, attendance and dashboard verification. Fix observed gaps in separate batches.
6. Review exact diffs and fresh test outputs before each deployment authorization.

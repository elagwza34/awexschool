# Owner SQL package

**Production execution requires separate release approval and a verified recovery point.** Local preparation does not imply production application.

1. Export the current Hostinger deployment SHA, database migration ledger, current function definition, relevant grants, and backup metadata. Confirm the existing recovery point can be restored in isolation.
2. Run [read-only preflight](01_READ_ONLY_PREFLIGHT.sql). Check the full ledger separately with `select version from supabase_migrations.schema_migrations order by version`. Confirm the historical reporting baseline, remedial session migration, assignment archive column, and assignment-grants migration are present and compatible. Compare the actual saved reporting body and grants with the expected baseline of the forward patch. Stop for missing prerequisites or any production-only rewrites, especially role-retirement changes. Reconcile drift before a CREATE OR REPLACE can overwrite it.
3. Compare the included migration files byte-for-byte with the canonical repository files [assignment archive](../../../../supabase/migrations/20261211120000_guard_archived_assignment_submissions.sql) and [remedial reporting](../../../../supabase/migrations/20261211130000_include_remedial_reporting_activity.sql).
4. Execute [10 assignment archive](10_ASSIGNMENT_ARCHIVE_GUARD.sql) only if absent and approved, then [11 verification](11_VERIFY_ASSIGNMENT.sql). Do not reapply a migration already verified in the ledger.
5. Execute [20 remedial reporting](20_REMEDIAL_REPORTING.sql) only if absent and approved, then [21 verification](21_VERIFY_REPORTING.sql).
6. Run [90 postflight](90_POST_MIGRATION_VERIFICATION.sql). Expect two security-definer routines with fixed search paths and an enabled assignment trigger. Reconcile manual application with the established migration-ledger procedure.
7. Perform authorized read-only acceptance. Deploy the matching application revision only after separate approval. Preserve Site Lock.

The reports change retains its previous public function signature and metric identifiers. Regular course and group filters exclude remedial classes, which have neither relationship. Remedial classes participate in unfiltered and matching stage, grade, subject and teacher views. No records are backfilled, deleted or rewritten. The archive guard can be deployed before the matching application without permitting archived submissions.

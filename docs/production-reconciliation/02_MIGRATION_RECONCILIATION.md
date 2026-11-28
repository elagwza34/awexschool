# Migration reconciliation

The earlier source audit correctly identified a repository gap, but production already exposes the enrollment, lesson-access and teacher-intake interfaces. The public definitions for four relevant RPCs and the teacher intake challenges table are present in `06_PHASE_01_7_MIGRATION.sql` outside the normal migration directory. The evidence establishes endpoint presence, with exact equivalence and migration provenance still pending.

The hosted attendance, owner and support RPCs are also visible. Their bodies and grants must be inspected before comparing them with the versioned migrations. The reconciliation run applied zero migrations and made zero migration-history changes. Future reconciliation should compare hosted definitions and recorded versions before adding a forward-only migration.

## Session pooler follow-up

The native PostgreSQL connection timed out before authentication. Production catalogs and history remain unverified. No migration files or history were changed.

## Recorded history versus visible schema

Production records 18 versions. The local versions `20261123123000`, `20261123130000`, `20261123140000`, `20261124000000`, `20261127120000`, and `20261127130000` are absent from the recorded history. The support and owner activity relations and key RPCs already exist. Presence does not prove all effects of either migration, and the chat and enrollment versions may have been superseded. Preserve current bodies and compare object-by-object before repairing history.

The new local lesson-completion migration is pending. The production completion table is absent. Recovery remains unverified, so no history repair or production DDL was executed.

## Metadata-only repair prepared

A fresh production query confirmed 18 recorded versions. Repository versions `20261123123000`, `20261123130000`, `20261123140000`, and `20261124000000` are compatibility placeholders with zero executable statements. The canonical migration that superseded them, `20261124010000`, is recorded. Reconciliation of these rows records compatibility only.

`20261127120000` and `20261127130000` have their effects present in production. Both read-only contracts passed. All five deployed RPC bodies match the repository byte-for-byte after converting repository line endings to CRLF. The deployed signatures, authenticated-only effective execution grants, fixed search paths, role, column types and defaults, constraints, scoped column grants, RLS definitions and expected indexes agree with the files. The affected tables reported no application triggers, and neither migration declares any. This establishes equivalent effects, while the original execution channel is unknown.

After a restorable production recovery point is verified, recheck the linked reference and the six absent versions. The exact metadata operation is:

```powershell
supabase migration repair --linked --status applied 20261123123000 20261123130000 20261123140000 20261124000000 20261127120000 20261127130000
```

Do not run the original migration SQL. Reread the ledger and both contracts after repair. This command was prepared and was not executed. The pending lesson-completion migration has real schema effects. Apply it through the normal migration path after backup and verification, never through ledger repair.

## Authorized production release

The user authorized proceeding without verified recovery. The Management API SQL transaction repaired 20261123123000, 20261123130000, 20261123140000, 20261124000000, 20261127120000, and 20261127130000, increasing the ledger from 18 to 24. Historical SQL was stored as metadata where applicable and was never replayed. A second transaction applied 20261128013202 and logged it atomically, increasing the ledger to 25. Both transactions checked fingerprints of existing profiles, lessons, enrollments, attendance, guardian links, and courses before committing.

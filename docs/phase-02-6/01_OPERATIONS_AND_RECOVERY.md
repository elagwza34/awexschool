# Phase 02.6 operations and recovery

## Recovery evidence

A fresh isolated PostgreSQL restore of the preserved November 26 production logical export passed. The archive SHA-256 matched its manifest. Restore took 23.052 seconds and the verifier compared 78 tables and 607 rows with zero data mismatches. The existing documented Supabase-specific extension exclusions still apply. The restore used a new loopback cluster in an access-restricted ignored workspace. Production was used only for metadata and transport checks.

The rehearsal proves recoverability of the historical snapshot within its documented scope. A current recovery point remains unavailable. Supabase lists zero physical backups with PITR disabled. Certificate-verified session-pooler probes timed out on all three addresses before authentication. The historical rehearsal does not cover the current 38-migration schema.

## Zero-additional-cost backup procedure

Run scripts/backup-production.ps1 from the canonical checkout after native TLS connectivity is restored. Provision a private libpq PGPASSFILE using the LiveSchool Postgres password. Use an existing access-controlled encrypted backup volume outside the repository. The script verifies the linked project and connection identity before writing a custom PostgreSQL archive and a password-free database role export. It restricts the new directory, validates the archive catalog, hashes artifacts, and writes the completion manifest only after successful verification.

Database content includes application records, Auth data, migration history, and Storage metadata where the database role can dump them. Storage object bytes require a separate authorized archive with its own manifest. PostgreSQL-managed roles and extensions need a compatible isolated restore target. Never restore over production. Review the archive catalog, restore into an empty loopback environment, then verify integrity, authorization, and service behavior before advancing the recovery checkpoint. Treat any directory without the manifest as incomplete.

Target recovery point age is at most 24 hours after daily backup execution is operational. The end-to-end recovery-time target is 60 minutes, including credentials, managed extension reconciliation, Storage, and smoke checks. Both are objectives. The measured 23.052 seconds covers only the historical database rehearsal. Scheduling current backup capture remains blocked on native database connectivity.

## Scheduled jobs and monitoring

scripts/check-production-jobs.ps1 verifies existence, active status, a recent successful execution within three scheduling intervals, and zero failed runs in the last 24 hours for all four LiveSchool pg_cron jobs. The production run passed exam finalization, exam reminders, finance notices, and session reminders on November 29, 2026. The check is read-only and exits nonzero when any expected job is unhealthy. Continuous alert delivery remains unconfigured.

## Storage

Production metadata shows one private receipt bucket, zero objects, and zero recorded bytes. The receipt bucket has a 262,144-byte size limit and accepts JPEG, PNG, and PDF. Two bucket-specific Storage policies were present. The connected Supabase account returned a permission denial for project details, so plan capacity and billing headroom were unverified. Uploads remain disabled. Live upload, failure, and cross-account access tests remain gated by capacity verification.

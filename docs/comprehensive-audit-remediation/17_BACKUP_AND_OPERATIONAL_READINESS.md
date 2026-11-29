# Backup and operational readiness

The native PostgreSQL 17 psql Session Pooler check with port 5432, sslmode=verify-full, system certificate roots and unattended authentication timed out on all three DNS addresses. Linked Supabase CLI read-only metadata remains available. Native pg_dump and pg_restore 17.11 are installed. Supabase physical backup listing returned zero backups and PITR disabled. Local Supabase status requires Docker or Podman, neither available on PATH. A verified current logical backup is unavailable. The production Postgres password would be supplied through a restricted local PGPASSFILE only after transport works. PGPASSFILE was unset in this run.

The November 26 historical isolated restoration verified 78 tables and 607 rows, with zero mismatches and approximately 23 seconds of restore time. It remains the historical recovery reference. No current encrypted snapshot or current restoration was produced. All four production scheduled jobs were healthy in a fresh read and reported zero 24-hour failures. Continuous monitoring and commercial recovery remain open. The finance receipt bucket is private, empty, limited to 256 KiB and accepts JPEG, PNG and PDF. The Supabase project connector denied the project details read on both checks. Plan capacity remains unverified and receipt uploads remain disabled.

## Follow-up TLS evidence

The PostgreSQL 17 Session Pooler probe on port 5432 reached TLS and returned certificate verification failure with the system trust store. The probe kept sslmode=verify-full. Supabase physical backup inventory again returned no archives and PITR disabled. A read-only CLI check reported database-side SSL enforcement disabled. This setting was left as found.

The backup script now accepts the Supabase CA through PGSSLROOTCERT and retains system trust as its default. A workspace or approved local CA file named in that variable is validated before opening the connection. The Postgres project password must be configured separately via the restricted local PGPASSFILE required by the script. The dashboard project CA and credential were unavailable in the current local environment. No new archive or isolated restoration was produced.

[Supabase Session Pooler certificate instructions](https://supabase.com/docs/guides/database/psql)

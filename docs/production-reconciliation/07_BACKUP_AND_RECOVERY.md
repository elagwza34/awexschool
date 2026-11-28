# Backup and recovery

The read-only Supabase CLI backup listing returned WAL-G enabled, PITR disabled, an empty physical-backups list and no physical-backup metadata. This does not establish whether a separately managed backup exists. No recoverable point, backup artifact, or restore capability was verified.

Before schema writes, record a confirmed recovery point and its restore procedure. Capture the live schema, migration history and affected data fingerprints, then review dependency-aware forward recovery. No restore or backup creation ran in this session.

## Session pooler and native tooling follow-up

PostgreSQL 17.11 `psql`, `pg_dump`, `pg_dumpall`, `pg_restore`, `initdb`, and `pg_ctl` are installed under `C:/Program Files/PostgreSQL/17/bin`. The SSL session-pooler probe for `aws-0-eu-west-1.pooler.supabase.com:5432` timed out across all three IPv4 destinations before authentication. No production archive or Storage object copy was generated.

A native local drill created a custom archive and a password-free roles export using synthetic data. A transactional restore into a separate database on the loopback cluster validated four schema markers and a role grant. Roles already existed in that cluster. This verifies the local tools and restore steps, with production extension compatibility, role import, and Supabase-managed objects still pending.

### Secure connection and backup prerequisites

1. Run from a network that can reach the session pooler on TCP 5432. Use the project?s **Postgres database password** for `postgres.ttldhvtrhsaiqxddcdwa`. The application API credential cannot authenticate to PostgreSQL.
2. For an interactive check, use the command below and enter the password directly in the hidden terminal prompt. For batch work, provision an owner-only libpq password file outside the repository via the approved secrets workflow and set `PGPASSFILE` in that shell. The entry format is `host:port:database:user:password`. Escape literal colons and backslashes according to libpq?s password file format. Keep the file and all backup artifacts on access-controlled encrypted storage.
3. After verifying server identity and dump privileges, capture a consistent full database logical archive, including application, Auth, migration history and Storage metadata. Export role definitions separately. Document managed-role and extension restore constraints. Preserve Storage object bytes separately with checksums and a manifest where applicable.
4. Inspect the archive catalog, record hashes and test restoration into an isolated local environment with matching extensions and roles. Verify table counts, integrity fingerprints and grants before marking the recovery gate complete.

```powershell
& 'C:/Program Files/PostgreSQL/17/bin/psql.exe' -X -W 'host=aws-0-eu-west-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.ttldhvtrhsaiqxddcdwa sslmode=verify-full sslrootcert=system connect_timeout=5' -c 'select current_database(), current_user, version();'
```


The production Storage API returned a successful empty bucket list using the configured server credential. No bucket was available to export through that API. PostgreSQL Storage metadata remains unverified until SQL connectivity is available.

## Transport diagnosis follow-up

The CLI project list confirms that `ttldhvtrhsaiqxddcdwa` is the linked healthy LiveSchool project in `eu-west-1`, PostgreSQL 17.11. The app URL, CLI project link and saved session-pooler user all match it.

The Codex filesystem sandbox is unrestricted and network access is enabled. On the same Windows host, native Node TCP connected to the pooler port and the HTTPS API. A PostgreSQL SSL negotiation probe timed out after connecting. Native psql also timed out using normal PostgreSQL negotiation. A separate direct TLS mode was rejected. The failure is beyond DNS/TCP establishment on the measured path. The exact host, intermediary or upstream cause remains unverified. No blanket Windows outbound deny was established from the profile defaults. No production data was copied or migrated.

The linked Management API SQL path resumed read-only metadata access. Native PostgreSQL still cannot complete SSL negotiation and the fresh backup listing remains empty with PITR disabled. Management SQL access alone did not establish recoverability.

## Certificate-verified retry

The verified linked session-pooler hostname is `aws-0-eu-west-1.pooler.supabase.com` and the session port is TCP 5432. DNS returned `34.241.16.247`, `108.128.216.176`, and `52.209.89.87`. PostgreSQL 17 `pg_isready` reported no response. Native `psql` with `sslmode=verify-full sslrootcert=system` timed out across all three addresses before authentication or certificate validation. The test did not relax verification. The native dump path remains blocked. The fresh supported Supabase backup listing returned zero physical backups and disabled PITR. No production recovery point was verified.

## Authorized production release

The user expressly waived the verified-backup prerequisite for this release. No recovery point was created or verified. The prior Hostinger application build was recorded separately. Database changes used preflight assertions, transactions, and existing-data fingerprints.

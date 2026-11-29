# Backup and operational readiness

The native PostgreSQL 17 psql Session Pooler check with port 5432, sslmode=verify-full, system certificate roots and unattended authentication timed out on all three DNS addresses. Linked Supabase CLI read-only metadata remains available. Native pg_dump and pg_restore 17.11 are installed. Supabase physical backup listing returned zero backups and PITR disabled. Local Supabase status requires Docker or Podman, neither available on PATH. A verified current logical backup is unavailable. The production Postgres password would be supplied through a restricted local PGPASSFILE only after transport works. PGPASSFILE was unset in this run.

The November 26 historical isolated restoration verified 78 tables and 607 rows, with zero mismatches and approximately 23 seconds of restore time. It remains the historical recovery reference. No current encrypted snapshot or current restoration was produced. All four production scheduled jobs were healthy in a fresh read and reported zero 24-hour failures. Continuous monitoring and commercial recovery remain open. The finance receipt bucket is private, empty, limited to 256 KiB and accepts JPEG, PNG and PDF. The Supabase project connector denied the project details read on both checks. Plan capacity remains unverified and receipt uploads remain disabled.

## Follow-up TLS evidence

The PostgreSQL 17 Session Pooler probe on port 5432 reached TLS and returned certificate verification failure with the system trust store. The probe kept sslmode=verify-full. Supabase physical backup inventory again returned no archives and PITR disabled. A read-only CLI check reported database-side SSL enforcement disabled. This setting was left as found.

The backup script now accepts the Supabase CA through PGSSLROOTCERT and retains system trust as its default. A workspace or approved local CA file named in that variable is validated before opening the connection. The Postgres project password must be configured separately via the restricted local PGPASSFILE required by the script. The dashboard project CA and credential were unavailable in the current local environment. No new archive or isolated restoration was produced.

[Supabase Session Pooler certificate instructions](https://supabase.com/docs/guides/database/psql)

## Current certificate and runtime blockers

A read-only retry from PostgreSQL 17 reached the Session Pooler. Command with project identity redacted:

```powershell
& 'C:/Program Files/PostgreSQL/17/bin/psql.exe' -X -w -qAt 'host=aws-0-eu-west-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.<project-ref> sslmode=verify-full sslrootcert=system connect_timeout=5' -c 'select 1'
```

Sanitized result: port 5432 returned `SSL error: certificate verify failed`. The authorized project connector returned a permission denial. Neither PGSSLROOTCERT nor PGPASSFILE was set. Download the official project CA from Supabase Database Settings, set PGSSLROOTCERT to the local certificate path and set PGPASSFILE to the restricted local project Postgres password file. The backup script can then retry with verify-full. The certificate chain and hostname remain unverified for this path. No current archive or isolated restore exists.

`supabase backups list` returned zero backups and PITR disabled. Read-only CLI SQL showed 38 migrations, zero commercial methods and offers, zero receipt objects, and uploads disabled. Storage quota headroom remains unverified.

`supabase status` returned `docker: command not found (podman also not found)`. No listeners were present on local Supabase API or database ports 54321 and 54322. `npm run test:qa:live` stopped at its disposable-environment guard. Auth, JWT issuance, RLS acceptance and storage state require an approved local Supabase stack and local allowlisted keys.

[Supabase project CA setup](https://supabase.com/docs/guides/database/psql)

## Manual input for the verified backup retry

Open the LiveSchool project in the Supabase Dashboard, navigate to Database Settings, find SSL Configuration, and select Download Certificate. Save the downloaded official CA locally. Configure the project Postgres password in a restricted libpq password file outside Git using the exact Session Pooler host, port 5432, database postgres and user postgres.<project-ref>. Supply the file path locally. Do not paste the password or the file contents into chat.

```powershell
$env:PGSSLROOTCERT = '<absolute path to downloaded project CA>'
$env:PGPASSFILE = '<absolute path to restricted libpq password file>'
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
& 'C:/Program Files/PostgreSQL/17/bin/psql.exe' -X -w 'host=aws-0-eu-west-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.<project-ref> sslmode=verify-full connect_timeout=10' -c 'select current_database()'
```

When hostname and chain verification succeeds, run the checked-in backup script against an approved existing encrypted backup volume and restore only into an isolated target. In this follow-up both local paths were unset. The connector did not yield the project CA. No current production backup or restore was executed.

[Official Supabase CA instructions](https://supabase.com/docs/guides/database/psql)

The November 30 authenticated QA follow-up confirmed authorized application Auth Admin and a separate project connector permission denial. The certificate-verified native retry against port 5432 returned `timeout expired` on all three resolved pooler addresses. PGSSLROOTCERT and PGPASSFILE were unset. The exact official CA download and local retry steps above remain applicable. No current backup or restoration was performed.

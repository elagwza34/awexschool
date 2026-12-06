# Production Release — SQL Handoff Index

All production SQL is executed **manually by the project owner** in the Supabase SQL Editor
(project `ttldhvtrhsaiqxddcdwa`). Never auto-apply these files.

## Migrations

| Order | Folder | Purpose | Apply when |
|---|---|---|---|
| 1 | `01_DISABLE_OWNER_BOOTSTRAP/` | Revoke `assign_owner_role(uuid)` RPC (P0 privilege-escalation fix) | AFTER the bootstrap-free app is deployed and SHA verified |

## Per-migration package contents
- `preflight.sql` — strictly read-only state check (run first).
- `migration.sql` — copy-ready change with a safety precondition.
- `postflight.sql` — strictly read-only verification (run last).
- `README.md` — owner instructions, expected results, rollback/recovery.

## Global rules
- Do not run any migration before proving the deployed application tolerates it.
- Do not modify `supabase_migrations.schema_migrations` manually; reconcile separately.
- Preserve the legitimate legacy Owner account throughout.
- UX/frontend changes require **no** SQL; only the Owner Bootstrap fix needs a migration.

## Status
- `01_DISABLE_OWNER_BOOTSTRAP`: APPLICATION DEPLOYED & VERIFIED (production `1fb80886`, main; security fix `6bf180b` in history). SQL migration PENDING owner execution.
- Production preflight (owner run): `assign_owner_role` EXECUTE = postgres only; service_role cannot call it; 1 active Owner "Mahmoud"; no mixed owner/learner.
- Migration is effectively a no-op for the target roles (they already lack EXECUTE) but is safe and recommended as defense-in-depth. postgres retains direct access.
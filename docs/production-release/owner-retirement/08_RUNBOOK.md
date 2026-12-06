# Deployment & Recovery Runbook (Phase 9)

## Phased rollout (owner-executed SQL; agent never executes production SQL)

### Stage 0 — Baseline
1. Confirm production SHA `1fb80886` (done).
2. Confirm owner preflight: 1 active Owner "Mahmoud", 6 disabled QA, no mixed owner/learner (done).

### Stage A — Expand (Admin == Owner, Owner still works)
3. Deploy compatibility code (admin-inclusive checks) — **requires approval**.
4. Owner applies expand migration (role arrays add admin, keep owner) — **owner SQL**.
5. Verify Admin can perform all Owner operations; Owner still works.

### Stage B — Convert account
6. Owner runs `01_CONVERT_OWNER_TO_ADMIN/preflight.sql` → `migration.sql` → `postflight.sql`.
7. Verify "Mahmoud" is now Admin, login works, profile intact.

### Stage C — Contract (remove Owner)
8. Owner runs `02_RETIRE_OWNER_ROLE/preflight.sql` → `migration.sql` → `postflight.sql`.
9. Verify: 0 owner assignments, owner role gone, owner functions dropped, admin intact, audit preserved.

### Stage D — Owner-free code
10. Deploy owner-free application code — **requires approval**.
11. Full regression (Phase 7).
12. Production acceptance.

## Recovery
- **App rollback:** redeploy prior Hostinger build (`1fb80886` build). Preserves DB schema/records.
- **DB rollback (Stage B):** re-insert owner, delete admin for target (owner-approved, time-boxed).
- **DB rollback (Stage C):** owner functions are dropped; restore requires owner-approved re-creation from migration source. `owner_account_activity` preserved.
- **Do NOT** activate disabled QA accounts.
- **Do NOT** delete historical audit.

## Hard rules
- No agent production SQL. No push/merge/deploy without approval. No force-push. No migration history changes. No RLS weakening.
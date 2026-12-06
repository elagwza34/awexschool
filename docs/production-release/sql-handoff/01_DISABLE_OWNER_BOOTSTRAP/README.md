# Owner-Executed Migration: Disable Owner Bootstrap RPC

## A. Preflight SQL
- **File:** `preflight.sql`
- **Type:** Strictly read-only (`BEGIN READ ONLY`).
- **Purpose:** Report the current state of `public.assign_owner_role(uuid)`:
  - Whether the function exists and is SECURITY DEFINER.
  - Current EXECUTE grants (expected: `service_role` only).
  - Count and identity of accounts holding the `owner` role.
  - Any account that mixes `owner` with `student`/`parent` (expected: none).
- **Expected result (confirmed by owner production run):**
  - `function_exists` = `true`
  - `current_execute_grants` = `[{grantee: postgres}]` (postgres only)
  - `service_role_can_execute` = `false` (the app already cannot call this RPC)
  - `owner_account_count` = 7 (1 active legitimate Owner "Mahmoud" + 6 disabled QA accounts)
  - `accounts_with_owner_and_learner` = `[]`
- **If preflight fails:** Do NOT apply the migration. Report the JSON output.

## B. Migration SQL
- **File:** `migration.sql`
- **Copy-ready** for Supabase SQL Editor.
- **What it does:** `REVOKE ALL ON FUNCTION public.assign_owner_role(uuid) FROM PUBLIC, anon, authenticated, service_role;`
- **Precondition:** Aborts if `assign_owner_role(uuid)` does not exist.
- **Preserves data:** No INSERT/UPDATE/DELETE. No schema changes. No ledger changes.

## C. Postflight SQL
- **File:** `postflight.sql`
- **Type:** Strictly read-only (`BEGIN READ ONLY`).
- **Purpose:** Confirm the RPC has no remaining EXECUTE grants and the Owner account is intact.
- **Expected result:**
  - `remaining_execute_grants` = `[{grantee: postgres}]` (postgres retains direct access; the migration does not revoke from postgres)
  - `owner_account_count` unchanged (7)
  - `owner_accounts` identical to preflight (1 active "Mahmoud" + 6 disabled QA)
  - `accounts_with_owner_and_learner` = `[]`
  - `no_service_role_or_authenticated_grants` = `true`

## D. Rollback / Recovery (SECURE — keeps the RPC disabled)
- **Default rollback = application redeploy only. The migration stays applied.**
  Redeploy the retained Hostinger build `01a241f3-fdb9-7223-ad03-9493cc2aaf7c`
  (the `a25844f` build). Do **NOT** re-grant `assign_owner_role`.
- **Why this is safe:** The previous app's `bootstrapOwner()` calls
  `admin.rpc("assign_owner_role")`. With the RPC revoked, that call returns an
  error and `bootstrapOwner()` returns `"failed"`, so the callback redirects to
  `/account?message=owner`. This is a benign no-op: the legitimate Owner account
  already exists and logs in normally. Automatic Owner Bootstrap stays disabled,
  which is the intended end state.
- **Do NOT run the re-grant below as a default rollback.** It would re-open the
  P0 privilege-escalation vector. Reserve it ONLY for an owner-approved,
  time-boxed recovery where the legacy bootstrap code must be temporarily
  restored AND the legitimate Owner is somehow locked out (not expected):
  ```sql
  -- OWNER-APPROVED EMERGENCY ONLY — re-opens the P0 vector. Not a default rollback.
  GRANT EXECUTE ON FUNCTION public.assign_owner_role(uuid) TO service_role;
  ```
- **Irreversible data?** No. The migration only revokes a privilege; it does not
  modify `account_roles` or any user data.

## E. Owner Instructions
1. **Exact filename:** `migration.sql` (this folder).
2. **Why required:** Removes the `assign_owner_role` RPC that allowed automatic Owner
   provisioning from the email-confirmation path (P0 privilege-escalation vector).
3. **When to apply:** ONLY AFTER the bootstrap-free application is deployed and the
   deployed SHA is verified.
4. **Application deployment order:** Deploy code FIRST, then apply this migration.
   The currently deployed app (`a25844f`) still calls the RPC; applying first would make
   owner auto-bootstrap return "failed".
5. **Expected preflight result:** See section A.
6. **Expected migration output:** `REVOKE ALL` (no rows returned).
7. **Expected postflight result:** See section C.
8. **If verification fails:** Do not proceed. Report preflight/migration/postflight output.
   Re-grant with the rollback statement in section D if the legitimate Owner is affected.

## Compatibility proof (code-level)
- Commit `6bf180b` deleted `src/features/auth/owner-bootstrap.ts`, the only caller of
  `assign_owner_role`.
- `grep -r assign_owner_role src/` returns no matches in the release candidate.
- Therefore the release-candidate application tolerates this migration.
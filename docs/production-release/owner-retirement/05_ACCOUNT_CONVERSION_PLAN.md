# Account Conversion Plan (Phase 4) — Owner → Admin

**Goal:** Convert the single legitimate Owner ("Mahmoud", `9430cf19-4c39-454f-a96e-6184de3c4c21`) to Admin, preserving Auth identity and profile. Do NOT convert all historical Owner accounts. Require explicit approval per account.

## Guarded conversion steps
1. **Preflight (read-only):** verify the target account is the approved legitimate Owner, is active, and has no conflicting roles.
2. **Migration (owner-executed):**
   - Insert `('admin')` into `account_roles` for the target.
   - Delete `('owner')` from `account_roles` for the target.
   - Do NOT touch `auth.users` or `public.profiles` (identity/profile preserved).
   - Record audit entry in `owner_account_activity` (kind='role_conversion').
3. **Postflight (read-only):** verify target has `admin` (not `owner`), profile intact, status active.

## Non-goals
- Do NOT convert the 6 disabled QA Owner accounts.
- Do NOT activate disabled accounts.
- Do NOT affect the previously corrected Student account.
- Do NOT drop owner role catalog until contract phase.

## Rollback
Re-insert `('owner')` and delete `('admin')` for the target (owner-approved, time-boxed). Identity/profile untouched.

## Explicit approval
Each privileged account conversion requires separate owner approval with the target user_id stated in the migration preflight.
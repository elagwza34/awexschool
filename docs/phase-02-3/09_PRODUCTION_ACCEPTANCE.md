# Production acceptance

The application was deployed from main at `a8043e3` when migrations `20261128170000` through `20261128170600` were applied in one transaction. The candidate migration files matched the isolated acceptance run. Preflight and postflight checks passed for existing row counts and access controls. The production migration ledger contains 37 entries.

Production had zero configured offers and payment methods at postflight. Receipt uploads remain disabled because available Storage quota could not be independently confirmed. No paid resource, gateway, or real financial transaction was created.

The existing backup waiver applies. PITR is disabled and production recovery remains unverified.

Production browser smoke passed for all 10 dedicated accounts across eight roles. Finance access was denied to the guest and Support accounts. Student and Parent views showed empty offer and order lists. The dedicated accounts and academic fixtures were returned to their inactive state after the run. Financial mutations were exercised against isolated Supabase.

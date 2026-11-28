# Proposed security and financial integrity

- Use integer minor units and explicit currency on each money record. Validate amounts and same-currency allocations transactionally. Keep discounts, settlements, reversals and liabilities distinct.
- Derive actors from verified JWT identity. Check scope in database RPCs. Start with deny-by-default RLS and explicit grants. Keep receipt and finance reads scoped to payer and authorized review or audit roles.
- Reviewers independently match the amount and normalized payment reference against the approved settlement source. Enforce uniqueness by method and receiving account namespace. Serialize confirmation, coupon redemption, payouts and refund approvals under row locks and idempotency keys.
- Use append-only posted history with linked compensating entries. Audit state changes, delegated authority, overrides, before and after state, timestamps and reasons. Never store financial secrets or receipt content in notifications.
- Propose private receipt storage, server-controlled paths, authenticated uploads and scoped downloads, short-lived links where needed, and file type and size validation. Set retention and deletion policy before activation. Capacity and egress must fit the existing zero-cost budget. [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- Reconcile posted movements against a settlement statement, record mismatches without rewriting history, and preserve evidence for independent review.

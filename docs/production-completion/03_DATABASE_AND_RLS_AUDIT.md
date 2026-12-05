# Database and RLS audit

Read-only inventory on project `ttldhvtrhsaiqxddcdwa` confirmed RLS on the relevant public and internal tables, executable RPC grants, a private `finance-receipts` bucket with two scoped object policies, and an inbox Broadcast policy. The Postgres Changes publication had no listed tables. Messaging uses private Broadcast refresh signals and re-reads authorized rows.

Applicant signup reservation and verified submission are service-only. Legacy public submission is service-only. The public tracking RPC accepts an opaque challenge. The admin review RPC has authenticated execute, so its internal role check remains essential.

The December ledger returned no versions. Live objects show both teacher intake implementations are functionally present. Manual SQL execution is consistent with that mismatch. Reconcile only after a separate definition, grants, RLS and ledger comparison. The owner must execute any approved ledger repair.

[Read-only inventory and postflight](sql/production-inventory.sql) · [Owner SQL handoff](sql/README.md)

[Scoped policy readback](sql/authorization-policies.sql) returned 23 public, two Storage, and one Realtime policy in the selected areas. Application reads are split between active administrators and qualifying requesters. Chat reads and attendance reads delegate to database scope checks. Realtime requires the authenticated account’s exact inbox topic and active messaging eligibility.

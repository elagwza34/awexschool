# Remaining issues

- Obtain working production SQL catalog access and verify an existing recoverable backup or create and verify an appropriate backup.
- Compare hosted definitions and grants with versioned SQL, then reconcile equivalent or missing effects.
- Verify attendance roster snapshots, authorization and persistence before consolidating the data path.
- Confirm authoritative progress sources and whether assessments are approved. Confirm commercial validity, cancellation and refund rules before exposing subscription states.
- Keep direct-chat sends gated. Determine approvals for other messaging and notification capabilities before enabling them.
- Complete route-level read/write and role verification. The static inventory flags candidate dependencies and does not establish integration.

## Route, finance and privilege follow-up

The existing 95-entry static route matrix was the starting point. A supplemental source scan found 40 files importing mock or preview modules and 21 files referencing `ownerClient`. These are review candidates, since a shared import does not prove production exposure.

- Production chat routes previously rendered fixture conversations. They now show availability status, with read-only fixtures limited to explicit test mode. Chat sending remains gated.
- The separate progress and subscription dashboard routes remain restricted. The current progress model is available on the authorized course lessons page after deployment of its schema.
- Subscription product and billing cadence, payor-to-learner mapping, access start and end, renewal, cancellation/grace, failed payment and refund/dispute effects, and authoritative payment reconciliation still need decisions. Existing `group_payments` and `teacher_earnings` do not define that contract.
- Parent schedule and attendance both resolve active learners. Schedule still duplicates guardian lookup logic. Attendance, assignment and operational readers still include privileged calls. Hosted RLS/grant inspection and role-based runtime acceptance are required before changing those clients. Public catalog and the new completion path already use session clients.
- Authenticated Supabase attendance mutation and cross-role persistence remain unverified. Local tests cover frozen snapshots, guardian scope, unavailable sessions and the authenticated RPC contract.

## Commercial decisions required

| Decision | Required input |
| --- | --- |
| Subscription plans | Eligible course or group bundles, prices, currencies and payer-to-learner relationship |
| Billing periods | One-time versus recurring plans, intervals and billing time zone |
| Payment confirmation | Authoritative source, settlement status, duplicate handling and manual review |
| Enrollment activation | Which confirmed events create access, including free and manual enrollments |
| Access expiry | Effective start and end, grace behavior and effect on existing progress |
| Renewal | Automatic or manual policy, retry rules and failure handling |
| Cancellation | Effective timing, partial periods and access consequences |
| Refunds | Eligibility, partial refunds, disputes and access consequences |
| Financial reconciliation | Authoritative ledger, provider-to-record matching, discrepancy ownership and audit trail |

No financial workflow was enabled. Subscription routes remain restricted.

The grouped schedule still needs its narrow privileged membership lookup because production withholds authenticated SELECT on group_members. Assignment scope retains a separate privileged guardian lookup pending its own data-access refactor. No financial or chat write workflows were enabled.

## Authorized production release

Real Supabase Auth browser acceptance for all five roles remains pending. The release did not enable production chat sending or paid workflows. Recovery remains unverified.

# Proposed database design

Add a minimal shared commercial model for products and offer revisions, order lines, payment claims, verified settlements and allocations, entitlements, and append-only financial events. Keep one authoritative posting for each cash movement. Use orders or accounting events to link existing group reservation records; preserve the legacy table history. The current group payment table requires a group request and should not force fabricated reservations for unrelated purchases.

Keep `teacher_earnings` as the existing session-earnings source. Add approved compensation agreements, course or group earning sources and payout allocations only where the policy requires them. Link existing session earnings to payout allocations and reconcile the prior status during any approved migration. Do not post the same liability twice.

Route approval through a transaction that locks the claim, order and relevant seat hold, enforces the confirmed reference and idempotency constraints, posts the settlement, reevaluates entitlement, and queues a notification. Confirm refunds in a transaction that checks the remaining refundable principal, posts a linked reversal, and recalculates access. Existing historic access stays distinct from commercial access.

Use authoritative posted events for date-range and course/group reports. Report confirmed collections, refunds, discount adjustments, pending and rejected amounts separately, outstanding receivables, teacher liabilities, expenses and net results on labeled bases. Use settlement posting timestamps for cash reports. Keep liabilities and expenses explicit and exclude pending or rejected claims from collections. Approve revenue recognition, accounting periods, treatment of discounts and liabilities, and split-allocation rules before building a net financial result.

Integrate the entitlement predicate with enrollment, group joins, lessons and exams while preserving release, progress, attendance and result history. Reuse existing persistent notifications with deduplication and no receipt content.

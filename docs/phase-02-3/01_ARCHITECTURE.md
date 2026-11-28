# Architecture discovery

The remote production branch is `b76a150`. The linked production migration ledger has 30 entries. Discovery used source inspection and read-only production SQL.

| Area | Verified current behavior |
| --- | --- |
| Course pricing | `courses` has no price or currency fields. The public pricing page is labeled as a preview and offers no checkout. `learning_groups.fee_minor` stores group fees. A listed fee establishes neither collection nor entitlement. |
| Enrollment and access | `course_enrollments` stores resolved student identity, review status, and reviewer information. The existing enrollment review RPC grants academic status independently of payment. Lesson and exam eligibility use active enrollment and relevant group membership. |
| Student subscriptions and reservations | The student subscription route uses a preview student and preview reservation state. Production `group_join_requests` can represent timed seat holds, paid status, and review, but contains zero rows. |
| Group payments | `group_payments` has a mandatory reservation FK, integer minor units, an EGP constraint, provider/reference uniqueness, and pending/succeeded/failed/refunded states. It contains zero rows. Its group-specific shape cannot represent general course and subscription payments. |
| Finance views | Admin and teacher finance pages read `teacher_earnings`. The teacher query scopes earnings through the assigned session. The table records one approved amount per session with an optional paid timestamp and contains zero rows. The existing views provide limited statements, not a revenue or payout workflow. |
| Security and notifications | Financial and reservation tables have RLS enabled. Authenticated users lack direct table SELECT and INSERT on the three legacy financial and reservation tables. No payment or receipt-named Storage bucket was found. Existing in-app notifications can carry recipient-scoped status signals. |

Reuse resolved academic relationships, assignment scope, group capacity records, existing finance navigation, and the notification subsystem. Replace preview data when a live commercial workflow is approved.

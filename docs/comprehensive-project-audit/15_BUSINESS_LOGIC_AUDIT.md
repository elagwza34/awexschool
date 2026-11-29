# Business logic audit

| Domain | Approved or implemented boundary | Remaining decision or verification |
|---|---|---|
| Catalog/enrollment | Published records and authorized enrollment are separate from account and course access. Group membership follows approval rules. | Verify capacity and concurrent approvals with dedicated fixtures. Do not infer access from a card. |
| Sessions and attendance | Assigned scheduling roles and frozen rosters preserve historical attendance. | Review conflict/cancellation transitions and guardian access after relationship changes. |
| Assignments and exams | Assignment submission is scoped; exams use versioned attempts, grading and explicit release. | Test boundary times, late policy, result correction and nontypical timing paths. |
| Subscriptions and payments | Term entitlement follows verified approved payments. Configured manual methods, coupons and reversals follow approved Phase 02.3 rules. | Approved methods and offers must be provisioned separately. Receipt capacity remains unverified. |
| Financial balances | Postings record financial events, separate refunds, earnings and payout. | Validate reconciliation, separation of duties, partial and reversed cases before commercial operation. |
| Identity and parental links | Active role plus record relationship controls dashboard data. | Check active-to-revoked paths and learner selection across pages. |
| Messaging and support | Participant and case-assignment scope applies, including to Owner/Admin private content. Student-to-student direct messages prohibited. | Confirm separate business policy before expanding technical escalation or retention behavior. |

Undefined policy goes to product approval. [Phase 02.3 rules](../phase-02-3/03_COMMERCIAL_BUSINESS_RULES.md) and [relationship matrix](08_FEATURE_RELATIONSHIP_MATRIX.md) document current boundaries.

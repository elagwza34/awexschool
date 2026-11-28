# Production acceptance

Hostinger completed build `01a22256-54d4-7215-9066-66f54b0c5143` for commit `b76a1501fc868a44f95792d397eb3da8321ea516` at `liveschool.awexen.com` on 2026-11-28.

Migrations `20261128160000` and `20261128160100` committed in one transaction. Pre-existing row counts matched and the ledger contains 30 entries. Readback confirmed RLS on all 13 academic tables, scoped authenticated RPC execution, and successful executions of both exam jobs.

| Live check | Result |
| --- | --- |
| Existing security and role login | Guest homepage and both exam routes returned 401. Login returned 200. All 10 dedicated accounts authenticated across eight roles. |
| Exam authoring | An assigned teacher used the live question editor to create and publish a group exam. |
| Attempt, autosave, and submission | An eligible student saved the answer, reloaded with it selected, and submitted. A different student could not read the attempt. |
| Explicit result release | SQL confirmed one released score of 1 out of 1. A fresh student session rendered the archived result. A targeted follow-up scoped the result check to the released-results section. |
| Guardian and staff scope | The linked parent saw the result. The unrelated parent did not. Support could not preview the exam or read grading data. The student's result did not include unreleased answer keys. |
| Delegation audit | A rollback-only production check confirmed Owner grant, exact Admin scope, immediate revocation, and both audit entries. |
| Cleanup | Archived the synthetic examination and retained its attempt and result. Verified Auth retirement for all ten dedicated accounts. Restored the synthetic course to draft and deactivated its group. |

The verified hosted test also covered concurrent starts and submits, expiration, and persisted answers using a disposable Supabase stack and a free standard GitHub runner. [Hosted test evidence](https://github.com/elagwza34/awexschool/actions/runs/46149318006)

The existing backup waiver remains in effect. PITR is disabled and production restore capability remains unverified. No paid branch or additional billable service was used. Payments, chat attachments, calls, and external notifications remain disabled.

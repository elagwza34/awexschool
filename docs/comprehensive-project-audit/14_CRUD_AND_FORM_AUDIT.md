# Forms and data management

| Area | Existing form/action path | Review gap |
|---|---|---|
| Registration, login and recovery | Auth form, email confirmation and reset action | Isolated device flows pass; deliverability and invalid-token production cases need current evidence. |
| Intake, applications and approval | Public teacher intake, tracking, Admin application workspace | Production CAPTCHA, controlled inbox, approval/rejection depend on earlier checkpoints and authorized fixtures. |
| Catalog, groups and enrollment | Admin content and group workspaces and scoped server actions | Draw explicit create/edit/publish/archive/reject matrix and cover duplicate/concurrent transitions. |
| Sessions and attendance | Session management and attendance forms | Preserve roster history, mutation authority, cancellation and conflict behavior. |
| Assignments | Teacher creation and student submission | Deadline, resubmission, refresh and role persistence require separate test cases. |
| Exams | Version/question operations, publish, reschedule and grading | Date/time UX issue LS-009. Check version consistency and correction audit. |
| Finance | Customer claims, staff actions, returns, ledger and exports | URL success indicator LS-013 and error fallback LS-014. Keep upload gated. |
| Tickets and permissions | Staff status/reply/escalation and Owner controls | Verify per-role transition and delegation, stale state and audit trail. |

The [control inventory](13_INTERACTIVE_CONTROL_INVENTORY.md) exposes line-level sources and candidate bindings for forms, selects and controller components. Persistence evidence is historical or isolated where indicated. Deleted or archived records, restore, concurrent edits and unsaved change behavior need individual control evidence before acceptance.

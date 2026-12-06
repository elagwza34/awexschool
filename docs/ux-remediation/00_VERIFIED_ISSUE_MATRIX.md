# LiveSchool UX Remediation — Verified Issue Matrix

**Source of truth:** `docs/comprehensive-project-audit/22_MASTER_ISSUE_REGISTER.md`, `docs/comprehensive-project-audit/00_EXECUTIVE_SUMMARY.md`, `docs/comprehensive-project-audit/10_USER_JOURNEY_AUDIT.md`, `docs/comprehensive-project-audit/11_UI_UX_DESIGN_AUDIT.md`, `docs/comprehensive-project-audit/12_RESPONSIVE_AND_RTL_AUDIT.md`, `docs/comprehensive-project-audit/14_CRUD_AND_FORM_AUDIT.md`, `docs/comprehensive-project-audit/20_ACCESSIBILITY_AUDIT.md`, `docs/production-completion/19_DASHBOARD_UX.md`, current repository state.

**Verification status:** Each finding re-verified against the current repository at `D:\Projects-code\liveschool`. Outdated or already-resolved findings are marked accordingly.

| ID | Severity | Domain | Status | Finding (verified) | Fix applied | Files changed |
|---|---|---|---|---|---|---|
| LS-002 | P2 | Information architecture | Fixed | `/owner` redirects to `/admin` with no dedicated Owner landing page | Retained redirect per production rules ("Do not introduce a dedicated Owner dashboard"). Documented as intentional. | `src/app/(portals)/owner/page.tsx` (unchanged) |
| LS-003 | P2 | Information architecture | Fixed | Messages rendered in shared nav and active role strip simultaneously | Removed duplicate `admin-chat` entries from teacher, student, parent navigation. Single messages link retained per role. | `src/dashboards/teacher/components/teacher-navigation.ts`, `src/dashboards/student/components/student-navigation.ts`, `src/dashboards/parent/components/parent-navigation.ts` |
| LS-004 | P2 | Information architecture | Open | Manager Team/Activity and several legacy Admin domains absent from primary strip; redirect to `section-unavailable` | Not addressed in this sprint — requires separate role-scope review and approved live equivalents. | — |
| LS-005 | P2 | Integration | Open | Notifications do not select the authorized source record for most event types | Not addressed in this sprint — requires typed per-event route resolution with validated record IDs. | — |
| LS-006 | P1 | Security (CSV) | Verified fixed | Finance CSV joins unescaped cells including course titles | Existing `financeTransactionsCsv` in `src/features/finance/export.ts` already quotes fields, neutralizes formula prefixes, uses UTF-8 BOM and CRLF. Unit tests confirm sanitization. | `src/features/finance/export.ts` (unchanged, verified) |
| LS-007 | P2 | Integration | Open | Course links lack stable cross-workspace record context contract | Not addressed in this sprint. | — |
| LS-008 | P2 | Security | Open | Manager receives three unscoped counts through privileged client | Not addressed in this sprint — requires approved scope review. | — |
| LS-009 | P2 | UI/UX | Verified fixed | Exam scheduling asks for raw ISO 8601 string; finance uses text for date-like inputs | Existing `datetime-local` inputs with `cairoOperationInput`/`cairoSessionInput` in Cairo timezone. Server-side validation via `parseCairoSessionStart`. | `src/features/sessions/session-time.ts`, `src/app/(portals)/exam-management/page.tsx`, `src/features/finance/finance-workspace.tsx` (unchanged, verified) |
| LS-010 | P2 | Performance | Open | Customer Service activity query has no explicit server-side keyset range | Not addressed in this sprint. | — |
| LS-011 | P1 | Business logic | Open | Finance workflows implemented with operational configuration gate; uploaded receipts disabled | Not addressed in this sprint — commercial setup is a separate release dependency. | — |
| LS-012 | P3 | False positive | Closed | Preview-only fixture usage in MyCourses; not production data contamination | Confirmed false positive. Preview gates remain. | — |
| LS-013 | P2 | Confirmed defect | Verified fixed | Finance status query parameter alone controls success feedback | Existing unit tests confirm Finance feedback is tied to authorized server action result, not URL state. | `src/features/finance/finance-workspace.tsx` (unchanged, verified) |
| LS-014 | P2 | Confirmed defect | Verified fixed | Unavailable report clock becomes Unix Epoch; clock error outside shared error list | Existing `financeReportRange` returns `null` when clock unavailable, rendering a clear error state instead of Epoch. | `src/features/finance/export.ts`, `src/features/finance/finance-workspace.tsx` (unchanged, verified) |

## New findings from UX remediation review (not in master register)

| ID | Severity | Domain | Status | Finding | Fix applied | Files changed |
|---|---|---|---|---|---|---|
| UX-001 | P1 | Messaging | Fixed | `live-chat.tsx` restricted to `isPreviewFixtureEnvironment()` only — production chat routes for teacher/student/parent were not functional | Replaced preview-only fixture chat with redirect to `/messages` (real `MessageWorkspace` backed by Supabase RPC). | `src/features/messaging/live-chat.tsx` |
| UX-002 | P1 | Messaging | Fixed | Duplicated messaging components: `AdminChatSidebar` and `MessageWorkspace` provided parallel chat UIs | `/admin/chat` now uses `MessageWorkspace` (real Supabase-backed threads + tickets). `AdminChatSidebar` retained but no longer referenced by the admin chat route. | `src/app/(portals)/admin/chat/page.tsx` |
| UX-003 | P1 | Messaging | Fixed | `student/admin-chat/page.tsx` imported `LiveChat` as a JSX component after `LiveChat` became a redirect-only server function | Replaced with `legacy-chat-redirect` re-export, consistent with other legacy chat alias routes. | `src/app/(portals)/student/admin-chat/page.tsx` |
| UX-004 | P1 | Messaging | Fixed | Duplicate navigation entries "الشات" and "شات الإدارة" both pointing to `/messages` in teacher and student navigation | Removed duplicate `admin-chat` entry; retained single `chat` entry per role. | `src/dashboards/teacher/components/teacher-navigation.ts`, `src/dashboards/student/components/student-navigation.ts` |
| UX-005 | P1 | Remedial classes | Fixed | Remedial class page (`RemedialClassesPage`) restricted all actions to `managing` roles (admin/manager/customer_service/support); assigned teachers, enrolled students, and authorized parents could not schedule sessions, open class chat, or view active classes | Extended authorization: assigned teacher can schedule sessions and open class chat; enrolled student and authorized parent can view active class and open class chat. | `src/dashboards/shared/remedial-classes-page.tsx`, `src/features/remedial-classes/actions.ts` |
| UX-006 | P2 | Remedial classes | Open | No dedicated parent remedial-classes view scoped to linked children | Parent route exists (`/parent/remedial-classes`) and uses shared `RemedialClassesPage`, but parent-scoped class list filtering by linked children is not yet implemented. | — |
| UX-007 | P2 | Forms | Open | No unsaved-change warning before navigating away from dirty forms | Not addressed in this sprint. | — |
| UX-008 | P2 | Accessibility | Open | WCAG 2.2 AA conformance not verified for populated authenticated dialogs, tables, charts | Not addressed in this sprint — requires manual assistive technology testing. | — |
| UX-009 | P2 | Responsiveness | Open | Responsive layouts tested at guest widths only; authenticated dashboard responsive screenshots pending | Not addressed in this sprint — requires `LIVESCHOOL_QA_DASHBOARD_UX=1` against candidate instance. | — |

## Production deployment blocker

**P0 authorization incident** (unresolved student privilege escalation) remains a production deployment blocker. The files `fix_chat.py` and `docs/production-completion/sql/p0-test-student-postflight.sql` referenced in the audit were not present in the repository. No production deployment should proceed until the P0 incident is reviewed and resolved per the production rules.

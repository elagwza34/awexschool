# LiveSchool UX Remediation — Remedial Class UX Integration Report

## Scope
Inspect existing production schema and current application implementation. Complete remedial class interfaces for Admin, authorized staff, assigned teachers, enrolled students, and authorized parents. Connect class management, teacher assignment, membership, scheduling, meeting links, attendance, chat, and notifications. Teachers must NOT create remedial classes.

## Database schema (already applied, verified)
Four migrations provide the production schema:

| Migration | Objects | Status |
|---|---|---|
| `20261201120000_remedial_classes.sql` | `remedial_classes`, `remedial_memberships`, `remedial_permissions`, `remedial_activity`; RLS policies; RPCs `remedial_delegate`, `remedial_save`, `remedial_assign`, `remedial_member`, `remedial_transition`, `remedial_candidates` | Applied |
| `20261201121000_manual_session_meetings.sql` | `session_meetings`; RPCs `manage_class_session_with_meeting`, `class_session_join_url` | Applied |
| `20261201122000_remedial_messaging.sql` | `chat_threads.remedial_class_id`; expanded `messaging_thread_scope`; RPCs `open_remedial_thread`; updated `messaging_member`, `messaging_thread_list`, `send_message`; trigger `remedial_inbox_event` | Applied |
| `20261205120000_remedial_sessions.sql` | `class_sessions.remedial_class_id`; triggers `class_session_teacher_consistency`, `capture_session_roster_on_insert`; RPCs `manage_remedial_session`, `manage_class_session`; policies `Remedial session audiences`; functions `remedial_session_audience`, `can_access_attendance_session`, `can_read_attendance_row`, `record_session_attendance` | Applied |

No new SQL was created in this remediation. Existing database functionality is reused.

## Frontend implementation

### Pages (all exist, use shared `RemedialClassesPage`)
| Route | Component | Roles |
|---|---|---|
| `/admin/remedial-classes` | `RemedialClassesPage` (via `admin-module.tsx` → `remedial-classes/index.tsx`) | Admin, Owner |
| `/manager/remedial-classes` | `RemedialClassesPage` | Manager |
| `/customer-service/remedial-classes` | `RemedialClassesPage` | Customer Service |
| `/support/remedial-classes` | `RemedialClassesPage` | Support |
| `/teacher/remedial-classes` | `RemedialClassesPage` | Teacher |
| `/student/remedial-classes` | `RemedialClassesPage` | Student |
| `/parent/remedial-classes` | `RemedialClassesPage` | Parent |

### Changes made

**`src/dashboards/shared/remedial-classes-page.tsx`**
- Added `isRemedialTeacher` (selected.teacher_id === account.user.id), `isRemedialStudent`, `isRemedialParent` role detection
- Added `canViewClass`: managing roles with view permission; assigned teacher; enrolled student on active/non-cancelled class; authorized parent
- Added `canScheduleClass`: managing roles with schedule grant; assigned teacher on scheduled/active class
- Added `canOpenConversation`: active class + (teacher or student or parent)
- Updated `RemedialSessionSchedule` to use `canScheduleClass` instead of `allowed("schedule")`
- Updated class chat button to use `canOpenConversation` (was restricted to teacher/student only; now includes parent)

**`src/features/remedial-classes/actions.ts`**
- Added `teacherSchedulePaths = new Set(["/teacher/remedial-classes"])`
- `updateRemedialSession` now allows `/teacher/remedial-classes` path in addition to admin paths
- Server-side `manage_remedial_session` RPC still enforces that the actor is the class teacher (RLS + security definer)

### Authorization rules (enforced)
- Teachers must NOT create remedial classes: `allowed("create")` requires `managing` role; teacher is not in `managing`
- Teachers can schedule sessions for classes they are assigned to (enforced by `manage_remedial_session` checking `classroom.teacher_id = auth.uid()`)
- Students can view active classes they are enrolled in and open class chat
- Parents can view classes of their linked children and open class chat
- Admin/Manager/CustomerService/Support manage classes via delegated `remedial_permissions`

### Connected features
| Feature | Connection |
|---|---|
| Class management | `remedial_save`, `remedial_transition` RPCs via `updateRemedialClass` |
| Teacher assignment | `remedial_assign` RPC via candidate selector |
| Membership | `remedial_member` RPC via add/remove student forms |
| Scheduling | `manage_remedial_session` RPC via `RemedialSessionSchedule` |
| Meeting links | `manualMeetingUrl` validates Google Meet / Zoom URLs; stored in `session_meetings` |
| Attendance | `/${role}/attendance?session=...` links from session list; `record_session_attendance` RPC |
| Chat | `open_remedial_thread` RPC → `/messages?thread=...` |
| Notifications | `remedial_inbox_event` trigger emits `remedial_teacher` / `remedial_membership` events; `notifications.tsx` routes to `/${role}/remedial-classes?class=...` |

## Verification
- `npm run typecheck` — passed
- `npm run lint` — 0 errors
- `npm test` — 384/384 passed

## Remaining (deferred)
- Dedicated parent remedial-classes view filtered by linked children (UX-006)
- Calendar view for remedial sessions (currently list-only)
- Cross-role notification deep-link verification for `remedical_*` events to actual class pages

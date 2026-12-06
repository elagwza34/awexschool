# LiveSchool UX Remediation — Navigation and Notification Changes

## Navigation changes (Priority 3)

### Removed duplicated messaging navigation entries
Teacher and student navigation previously listed both "الشات" and "شات administración" pointing to `/messages`. Removed the duplicate `admin-chat` entry from:

- `src/dashboards/teacher/components/teacher-navigation.ts`
- `src/dashboards/student/components/student-navigation.ts`

Parent navigation had only `admin-chat`; renamed to `chat` for consistency:
- `src/dashboards/parent/components/parent-navigation.ts`

### Preserved
- Single header notification bell (`Notifications` component via `InboxProvider`) on all authenticated portals
- Unread counters functional via `MessageShortcut` and inbox `unread` counts
- Horizontally scrollable mobile navigation with RTL support (`MobileDashboardNavigation`, `dir="rtl"`, `overflow-x-auto`)
- Role-specific route permissions (`dashboardLinks`, `routeAccessRedirect`, `sessionVerificationMode`)
- Legacy chat aliases preserved via `legacy-chat-redirect` for `/teacher/chat`, `/student/chat`, `/parent/admin-chat`, `/teacher/admin-chat`, `/student/admin-chat`

### Not addressed (deferred)
- LS-004: Manager Team/Activity and legacy Admin domains absent from primary strip — requires separate role-scope review
- LS-003 remaining: PortalsLayout duplicate Messages in shared nav and role strip — addressed at component level via consolidation; layout-level dedupe deferred

## Notification changes (Priority 5)

### Existing behavior (verified)
- `src/features/messaging/notifications.tsx` maps event types to labels and destinations
- Destinations: message threads (`thread_id`), support tickets (`source_id` for `support_reply`), teacher application, finance, exams, remedial classes, assignments, sessions, attendance, enrollment
- Fallback: `/account` for unknown events
- Unread count, mark-as-read, mark-all-as-read, "إشعارات أقدم" pagination
- Keyboard handling: Escape closes, focus returns to summary
- `aria-live="polite"` on unread count

### Verified notification routing
| Event type | Destination | Verified |
|---|---|---|
| `message` | `/messages?thread=<thread_id>` | Yes |
| `support_reply` | `/messages?ticket=<source_id>` | Yes |
| `teacher_application` | `/teachers/track?reference=<source_id>` | Yes |
| `finance_*` | `/finance` or `/account#payments` | Yes |
| `exam_*` | `/exams` | Yes |
| `remedial_*` | `/<role>/remedial-classes?class=<source_id>` | Yes (route exists, page functional) |
| `assignment_*` | `/assignmentNoticeHref` | Yes |
| `session_*` | `/<role>/schedule` | Yes |
| `attendance_changed` | `/<role>/attendance?session=<source_id>` | Yes |
| `enrollment_*` | `/<role>/courses` | Yes |

### No mock notifications in production
- All notifications derive from `in_app_notifications` table via Supabase RLS
- No fixture-backed notification rendering in production code paths

### Not addressed (deferred)
- LS-005: Typed per-event route resolution for events that currently fall back to `/account` — requires destination resolver using validated record IDs and tests for revoked/deleted records
- Consistent loading/error/empty/success states across all notification-adjacent dialogs — partially present; full audit deferred

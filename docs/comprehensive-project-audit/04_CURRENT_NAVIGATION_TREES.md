# Current navigation trees

Source: [role link composition](../../src/features/auth/dashboard-roles.ts), [role strip renderer](../../src/components/layout/live-portal-navigation.tsx) and [shared portal layout](../../src/app/%28portals%29/layout.tsx). The live primary portal navigation is a horizontally scrollable tab strip. The URLs below are in rendered definition order. Manager Team/Activity and legacy Admin pages redirect through the live allowlist; the [runtime matrix](25_RUNTIME_EVIDENCE.md) lists exact paths.

Shared second navigation row: Messages, Exams for academic roles/Manager/Admin/Owner, Finance except Support-only, role-default Reports, notifications. The non-admin role strip appends Account.

## Owner

/owner redirects to /admin. The Admin role strip applies.

## Admin

/admin, /admin/catalog, /admin/teachers, /admin/group-requests, /messages, /admin/schedule, /admin/assignments, /account.

## Manager

/manager, /manager/requests, /messages; Team and Activity exist as routes outside the primary strip.

## Customer Service

/customer-service, /customer-service/requests, /customer-service/activity, /messages.

## Support

/support, /support/requests, /support/activity, /messages.

## Teacher

/teacher, /teacher/profile, /teacher/courses, /teacher/groups, /teacher/sessions, /teacher/finance, /teacher/schedule, /teacher/attendance, /teacher/assignments, /teacher/progress, /teacher/reviews, /messages.

## Student

/student, /student/courses, /student/progress, /student/schedule, /student/attendance, /student/assignments, /messages.

## Parent

/parent, /parent/courses, /parent/progress, /parent/schedule, /parent/attendance, /parent/assignments, /messages.

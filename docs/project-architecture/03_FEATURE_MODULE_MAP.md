# Feature module ownership

| Capability | Current owner |
| --- | --- |
| Authentication, registration and role routing | src/features/auth |
| Courses, academic catalog and live enrollment | src/features/catalog |
| Curriculum authoring and learning reader | src/features/content |
| Group membership and enrollment preview | src/features/enrollments |
| Schedules and session mutations | src/features/sessions |
| Attendance reads, actions and fixtures | src/features/attendance |
| Assignment rules and actions | src/features/assignments |
| Exams | src/features/exams |
| Subscriptions, transactions and teacher finance | src/features/finance |
| Messaging, inbox refresh and notifications | src/features/messaging |
| Legacy chat preview | src/features/chat |
| Support and service state | src/features/support |
| Reports and CSV | src/features/reporting |
| Integration settings | src/features/integrations |
| Teacher onboarding and public profile | src/features/teachers |
| Lesson preview and public presentation | src/features/lessons and src/features/home |
| Administrative directory and system read probe | src/dashboards/admin/pages/admin-module.tsx |

The parent guardian read scope is shared by attendance, assignments and learning views. Its database relationship checks are in src/features/attendance/guardian-learner-scope.ts.

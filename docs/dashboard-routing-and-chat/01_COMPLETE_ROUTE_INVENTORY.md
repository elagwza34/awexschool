# Route inventory

Discovered 100 page files and 2 route handlers. The table records source files, nearest layouts and direct dependency clues. Menu destinations, shared permission boundaries and executed tests are recorded in the companion reports. The presence of a source file does not establish production reachability or completed control coverage.

| Role or area | URL | Title | Component | Nearest layout | Direct feature references | Direct actions | Source classification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| admin | `/admin/assignments` | Rendered by page | `src/app/(portals)/admin/assignments/page.tsx` | `src/app/(portals)/admin/layout.tsx` | live-assignments | See source | Source present |
| admin | `/admin/catalog` | إدارة المقررات | `src/app/(portals)/admin/catalog/page.tsx` | `src/app/(portals)/admin/layout.tsx` | supabase-server, form-controls, catalog-admin-actions | getAccount, redirect | Source present |
| admin | `/admin/chat` | Rendered by page | `src/app/(portals)/admin/chat/page.tsx` | `src/app/(portals)/admin/layout.tsx` | live-chat | See source | Legacy chat alias |
| admin | `/admin/content` | Rendered by page | `src/app/(portals)/admin/content/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, workspace | See source | Legacy preview wrapper |
| admin | `/admin/curricula` | إدارة المناهج | `src/app/(portals)/admin/curricula/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, workspace | See source | Legacy preview wrapper |
| admin | `/admin/enrollments` | Rendered by page | `src/app/(portals)/admin/enrollments/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, management-header, workspace | See source | Legacy preview wrapper |
| admin | `/admin/finance` | Rendered by page | `src/app/(portals)/admin/finance/page.tsx` | `src/app/(portals)/admin/layout.tsx` | live-operations-section, admin-teachers-nav | See source | Source present |
| admin | `/admin/group-requests` | Rendered by page | `src/app/(portals)/admin/group-requests/page.tsx` | `src/app/(portals)/admin/layout.tsx` | live-operations-section, admin-learning-groups | See source | Source present |
| admin | `/admin/integrations` | ربط Meet وZoom / لوحة الإدارة | `src/app/(portals)/admin/integrations/page.tsx` | `src/app/(portals)/admin/layout.tsx` | supabase-server | getAccount, redirect | Source present |
| admin | `/admin/learn/[courseId]` | المحتوى التعليمي | `src/app/(portals)/admin/learn/[courseId]/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, reader | See source | Legacy preview wrapper |
| admin | `/admin` | لوحة الإدارة | `src/app/(portals)/admin/page.tsx` | `src/app/(portals)/admin/layout.tsx` | supabase-server, owner-administration-actions, dashboard-roles | getAccount, redirect | Source present |
| admin | `/admin/permissions` | إدارة صلاحيات الأدوار / لوحة الإدارة | `src/app/(portals)/admin/permissions/page.tsx` | `src/app/(portals)/admin/layout.tsx` | dashboard-roles, supabase-server, admin-permissions | getAccount, redirect | Source present |
| admin | `/admin/schedule` | Rendered by page | `src/app/(portals)/admin/schedule/page.tsx` | `src/app/(portals)/admin/layout.tsx` | live-operations-section | See source | Source present |
| admin | `/admin/settings` | إعدادات المنصة / لوحة الإدارة | `src/app/(portals)/admin/settings/page.tsx` | `src/app/(portals)/admin/layout.tsx` | account-actions, supabase-server, social-links-settings | getAccount, redirect | Source present |
| admin | `/admin/teacher-applications` | Rendered by page | `src/app/(portals)/admin/teacher-applications/page.tsx` | `src/app/(portals)/admin/layout.tsx` | supabase-server, application-actions, admin-teachers-nav | getAccount, redirect | Source present |
| admin | `/admin/teachers` | المدرسين / لوحة الإدارة | `src/app/(portals)/admin/teachers/page.tsx` | `src/app/(portals)/admin/layout.tsx` | supabase-server, admin-teacher-actions, admin-teachers-nav, teacher-onboarding-dialog | getAccount, redirect | Source present |
| admin | `/admin/team` | Rendered by page | `src/app/(portals)/admin/team/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, management-header, team-management | See source | Legacy preview wrapper |
| admin | `/admin/users` | إدارة المستخدمين والأدوار | `src/app/(portals)/admin/users/page.tsx` | `src/app/(portals)/admin/layout.tsx` | portal-shell, management-header, admin-users-workspace | See source | Legacy preview wrapper |
| customer-service | `/customer-service/activity` | Rendered by page | `src/app/(portals)/customer-service/activity/page.tsx` | `src/app/(portals)/layout.tsx` | customer-service-workspace | See source | Source present |
| customer-service | `/customer-service` | Rendered by page | `src/app/(portals)/customer-service/page.tsx` | `src/app/(portals)/layout.tsx` | customer-service-workspace | See source | Source present |
| customer-service | `/customer-service/requests` | Rendered by page | `src/app/(portals)/customer-service/requests/page.tsx` | `src/app/(portals)/layout.tsx` | customer-service-workspace | See source | Source present |
| Portal | `/exam-management` | إدارة الاختبارات والتقارير | `src/app/(portals)/exam-management/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, actions, question-editor | getAccount, redirect, notFound | Source present |
| Portal | `/exams/[attempt]` | Rendered by page | `src/app/(portals)/exams/[attempt]/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, attempt | getAccount, redirect, notFound | Source present |
| Portal | `/exams` | الاختبارات والنتائج | `src/app/(portals)/exams/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, actions | getAccount, redirect | Source present |
| Portal | `/finance` | الاشتراكات والمعاملات المالية | `src/app/(portals)/finance/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, operations, actions, money, payment-form | getAccount, redirect, notFound | Source present |
| manager | `/manager/activity` | Rendered by page | `src/app/(portals)/manager/activity/page.tsx` | `src/app/(portals)/manager/layout.tsx` | staff-workspace | See source | Source present |
| manager | `/manager` | Rendered by page | `src/app/(portals)/manager/page.tsx` | `src/app/(portals)/manager/layout.tsx` | operations-overview | See source | Source present |
| manager | `/manager/requests` | Rendered by page | `src/app/(portals)/manager/requests/page.tsx` | `src/app/(portals)/manager/layout.tsx` | supabase-server, staff-workspace, service-ticket-reads | getAccount, redirect | Source present |
| manager | `/manager/team` | Rendered by page | `src/app/(portals)/manager/team/page.tsx` | `src/app/(portals)/manager/layout.tsx` | staff-workspace | See source | Source present |
| Portal | `/messages` | المحادثات | `src/app/(portals)/messages/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, conversation-link, message-workspace | getAccount, redirect | Production inbox |
| Portal | `/notifications` | الإشعارات | `src/app/(portals)/notifications/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, notifications | getAccount, redirect | Source present |
| owner | `/owner` | لوحة المالك | `src/app/(portals)/owner/page.tsx` | `src/app/(portals)/layout.tsx` | See source | redirect | Source present |
| parent | `/parent/admin-chat` | Rendered by page | `src/app/(portals)/parent/admin-chat/page.tsx` | `src/app/(portals)/parent/layout.tsx` | live-chat | See source | Legacy chat alias |
| parent | `/parent/assignments` | Rendered by page | `src/app/(portals)/parent/assignments/page.tsx` | `src/app/(portals)/parent/layout.tsx` | live-assignments | See source | Source present |
| parent | `/parent/attendance` | Rendered by page | `src/app/(portals)/parent/attendance/page.tsx` | `src/app/(portals)/parent/layout.tsx` | live-attendance | See source | Source present |
| parent | `/parent/courses/[childId]` | Rendered by page | `src/app/(portals)/parent/courses/[childId]/page.tsx` | `src/app/(portals)/parent/layout.tsx` | portal-shell, dashboard-view, data | notFound | Legacy preview wrapper |
| parent | `/parent/courses` | Rendered by page | `src/app/(portals)/parent/courses/page.tsx` | `src/app/(portals)/parent/layout.tsx` | my-courses | See source | Source present |
| parent | `/parent/help` | طلبات ولي الأمر للدعم | `src/app/(portals)/parent/help/page.tsx` | `src/app/(portals)/parent/layout.tsx` | portal-shell, request-form | See source | Legacy preview wrapper |
| parent | `/parent/learn/[courseId]` | المحتوى التعليمي | `src/app/(portals)/parent/learn/[courseId]/page.tsx` | `src/app/(portals)/parent/layout.tsx` | portal-shell, reader | See source | Legacy preview wrapper |
| parent | `/parent` | Rendered by page | `src/app/(portals)/parent/page.tsx` | `src/app/(portals)/parent/layout.tsx` | my-courses | See source | Source present |
| parent | `/parent/progress` | التقدّم والنشاط | `src/app/(portals)/parent/progress/page.tsx` | `src/app/(portals)/parent/layout.tsx` | live-progress | See source | Source present |
| parent | `/parent/schedule` | Rendered by page | `src/app/(portals)/parent/schedule/page.tsx` | `src/app/(portals)/parent/layout.tsx` | live-operations-section | See source | Source present |
| Portal | `/reports` | تقارير النشاط | `src/app/(portals)/reports/page.tsx` | `src/app/(portals)/layout.tsx` | supabase-server, print-report, activity | getAccount, redirect | Source present |
| student | `/student/admin-chat` | Rendered by page | `src/app/(portals)/student/admin-chat/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-chat | See source | Legacy chat alias |
| student | `/student/assignments` | Rendered by page | `src/app/(portals)/student/assignments/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-assignments | See source | Source present |
| student | `/student/attendance` | Rendered by page | `src/app/(portals)/student/attendance/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-attendance | See source | Source present |
| student | `/student/chat` | Rendered by page | `src/app/(portals)/student/chat/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-chat | See source | Legacy chat alias |
| student | `/student/courses` | Rendered by page | `src/app/(portals)/student/courses/page.tsx` | `src/app/(portals)/student/layout.tsx` | my-courses | See source | Source present |
| student | `/student/help` | طلبات الطالب للدعم | `src/app/(portals)/student/help/page.tsx` | `src/app/(portals)/student/layout.tsx` | portal-shell, request-form | See source | Legacy preview wrapper |
| student | `/student/learn/[courseId]` | المحتوى التعليمي | `src/app/(portals)/student/learn/[courseId]/page.tsx` | `src/app/(portals)/student/layout.tsx` | portal-shell, reader | See source | Legacy preview wrapper |
| student | `/student/library` | Rendered by page | `src/app/(portals)/student/library/page.tsx` | `src/app/(portals)/student/layout.tsx` | portal-shell, workspace | See source | Legacy preview wrapper |
| student | `/student` | Rendered by page | `src/app/(portals)/student/page.tsx` | `src/app/(portals)/student/layout.tsx` | my-courses | See source | Source present |
| student | `/student/progress` | التقدّم والنشاط | `src/app/(portals)/student/progress/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-progress | See source | Source present |
| student | `/student/schedule` | Rendered by page | `src/app/(portals)/student/schedule/page.tsx` | `src/app/(portals)/student/layout.tsx` | live-operations-section | See source | Source present |
| student | `/student/subscriptions` | اشتراكاتي | `src/app/(portals)/student/subscriptions/page.tsx` | `src/app/(portals)/student/layout.tsx` | portal-shell, student-subscriptions | See source | Legacy preview wrapper |
| support | `/support/activity` | Rendered by page | `src/app/(portals)/support/activity/page.tsx` | `src/app/(portals)/support/layout.tsx` | customer-service-workspace | See source | Source present |
| support | `/support` | Rendered by page | `src/app/(portals)/support/page.tsx` | `src/app/(portals)/support/layout.tsx` | customer-service-workspace | See source | Source present |
| support | `/support/requests` | Rendered by page | `src/app/(portals)/support/requests/page.tsx` | `src/app/(portals)/support/layout.tsx` | customer-service-workspace | See source | Source present |
| teacher | `/teacher/admin-chat` | Rendered by page | `src/app/(portals)/teacher/admin-chat/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-chat | See source | Legacy chat alias |
| teacher | `/teacher/assignments` | Rendered by page | `src/app/(portals)/teacher/assignments/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-assignments | See source | Source present |
| teacher | `/teacher/attendance` | Rendered by page | `src/app/(portals)/teacher/attendance/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-attendance | See source | Source present |
| teacher | `/teacher/chat` | Rendered by page | `src/app/(portals)/teacher/chat/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-chat | See source | Legacy chat alias |
| teacher | `/teacher/content` | Rendered by page | `src/app/(portals)/teacher/content/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | portal-shell, workspace | See source | Legacy preview wrapper |
| teacher | `/teacher/courses` | Rendered by page | `src/app/(portals)/teacher/courses/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | teacher-courses | See source | Source present |
| teacher | `/teacher/finance` | Rendered by page | `src/app/(portals)/teacher/finance/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-operations-section | See source | Source present |
| teacher | `/teacher/groups` | Rendered by page | `src/app/(portals)/teacher/groups/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-operations-section | See source | Source present |
| teacher | `/teacher/learn/[courseId]` | المحتوى التعليمي | `src/app/(portals)/teacher/learn/[courseId]/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | portal-shell, reader | See source | Legacy preview wrapper |
| teacher | `/teacher` | Rendered by page | `src/app/(portals)/teacher/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | teacher-courses | See source | Source present |
| teacher | `/teacher/profile` | الملف الشخصي | `src/app/(portals)/teacher/profile/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | supabase-server | getAccount, redirect | Source present |
| teacher | `/teacher/progress` | التقدّم والنشاط | `src/app/(portals)/teacher/progress/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-progress | See source | Source present |
| teacher | `/teacher/reviews` | Rendered by page | `src/app/(portals)/teacher/reviews/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-assignments | See source | Source present |
| teacher | `/teacher/schedule` | Rendered by page | `src/app/(portals)/teacher/schedule/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-operations-section | See source | Source present |
| teacher | `/teacher/sessions` | Rendered by page | `src/app/(portals)/teacher/sessions/page.tsx` | `src/app/(portals)/teacher/layout.tsx` | live-operations-section | See source | Source present |
| Portal | `/workspace/[role]/[area]` | المستخدمون والأدوار | `src/app/(portals)/workspace/[role]/[area]/page.tsx` | `src/app/(portals)/layout.tsx` | workspace, admin-users-workspace, mock-data, permissions, group-workspace, join-requests | notFound | Source present |
| Public / service | `/contact` | تواصل معنا | `src/app/(public)/contact/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server | See source | Source present |
| Public / service | `/courses/[courseId]/lessons` | دروس | `src/app/(public)/courses/[courseId]/lessons/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server, lesson-progress-actions, lesson-progress, form-controls, live-catalog | getAccount, notFound, redirect | Source present |
| Public / service | `/courses/[courseId]` | مقرر غير موجود | `src/app/(public)/courses/[courseId]/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server, form-controls, enrollment-actions, live-catalog, catalog-data | getAccount, notFound | Source present |
| Public / service | `/courses` | المقررات | `src/app/(public)/courses/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-data, query | See source | Source present |
| Public / service | `/dashboards` | Rendered by page | `src/app/(public)/dashboards/page.tsx` | `src/app/(public)/layout.tsx` | See source | redirect | Source present |
| Public / service | `/faq` | الأسئلة الشائعة | `src/app/(public)/faq/page.tsx` | `src/app/(public)/layout.tsx` | public-info-data | See source | Source present |
| Public / service | `/grades/[gradeId]` | Rendered by page | `src/app/(public)/grades/[gradeId]/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-presentation, live-catalog-card | notFound | Source present |
| Public / service | `/groups` | المجموعات الدراسية | `src/app/(public)/groups/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server, public-groups-data | See source | Source present |
| Public / service | `/home-2` | الصفحة التعليمية | `src/app/(public)/home-2/page.tsx` | `src/app/(public)/layout.tsx` | platform-hero-image, mock-data, live-catalog, catalog-presentation, grade-finder | See source | Source present |
| Public / service | `/lessons/[lessonId]` | Rendered by page | `src/app/(public)/lessons/[lessonId]/page.tsx` | `src/app/(public)/layout.tsx` | See source | redirect | Source present |
| Public / service | `/` | طريق واضح | `src/app/(public)/page.tsx` | `src/app/(public)/layout.tsx` | platform-hero-image, live-catalog-card, live-catalog, catalog-presentation, grade-finder, reference-home, teachers-carousel | See source | Source present |
| Public / service | `/pricing` | نماذج الباقات التوضيحية | `src/app/(public)/pricing/page.tsx` | `src/app/(public)/layout.tsx` | public-info-data | See source | Source present |
| Public / service | `/search` | البحث | `src/app/(public)/search/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog-card, catalog-data, live-catalog, catalog-browser, query | See source | Source present |
| Public / service | `/stages/[stageId]` | Rendered by page | `src/app/(public)/stages/[stageId]/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-presentation | notFound | Source present |
| Public / service | `/stages` | المراحل الدراسية | `src/app/(public)/stages/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-presentation | See source | Source present |
| Public / service | `/subjects/[subjectId]` | Rendered by page | `src/app/(public)/subjects/[subjectId]/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-presentation, catalog-data, live-catalog-card, catalog-browser, query | notFound | Source present |
| Public / service | `/subjects` | المواد التعليمية | `src/app/(public)/subjects/page.tsx` | `src/app/(public)/layout.tsx` | live-catalog, catalog-presentation | See source | Source present |
| Public / service | `/teachers/[teacherId]` | Rendered by page | `src/app/(public)/teachers/[teacherId]/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server | notFound | Source present |
| Public / service | `/teachers/apply` | انضم كمدرس | `src/app/(public)/teachers/apply/page.tsx` | `src/app/(public)/layout.tsx` | auth-card, supabase-server, live-application-form, teacher-intake-security, teacher-session | See source | Source present |
| Public / service | `/teachers` | المدرسين | `src/app/(public)/teachers/page.tsx` | `src/app/(public)/layout.tsx` | supabase-server | See source | Source present |
| Public / service | `/teachers/track` | متابعة طلب تقديم مدرس | `src/app/(public)/teachers/track/page.tsx` | `src/app/(public)/layout.tsx` | auth-card, live-tracking-form, teacher-intake-security | See source | Source present |
| Public / service | `/track-request` | Rendered by page | `src/app/(public)/track-request/page.tsx` | `src/app/(public)/layout.tsx` | See source | redirect | Source present |
| Public / service | `/account/callback` | Rendered by page | `src/app/account/callback/route.ts` | `src/app/layout.tsx` | supabase-server, owner-bootstrap | redirect | Source present |
| Public / service | `/account` | حساب LiveSchool | `src/app/account/page.tsx` | `src/app/layout.tsx` | supabase-server, account-actions, dashboard-roles | getAccount, redirect | Source present |
| Public / service | `/api/chat-attachment` | Rendered by page | `src/app/api/chat-attachment/route.ts` | `src/app/layout.tsx` | See source | See source | Source present |
| Public / service | `/login` | تسجيل الدخول | `src/app/login/page.tsx` | `src/app/layout.tsx` | account-actions, auth-card, form-controls | See source | Source present |
| Public / service | `/register` | تسجيل جديد | `src/app/register/page.tsx` | `src/app/layout.tsx` | account-actions, auth-card, form-controls | See source | Source present |
| Public / service | `/reset-password` | استعادة كلمة المرور | `src/app/reset-password/page.tsx` | `src/app/layout.tsx` | account-actions, auth-card, form-controls | See source | Source present |

## Executed URL checks on b214b7d

Guest status is from the isolated production-mode preview. Authenticated status is from dedicated sessions on production. Dynamic routes used one representative parameter. Status codes reflect the initial response and do not establish per-control behavior.

| Route template | Guest | Authenticated role probes |
| --- | ---: | --- |
| `/` | 200 | Pending |
| `/account` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/account/callback` | 307 | Pending |
| `/admin` | 307 | owner: 200, admin: 200 |
| `/admin/assignments` | 307 | owner: 200, admin: 200 |
| `/admin/catalog` | 307 | owner: 200, admin: 200 |
| `/admin/chat` | 307 | owner: 200, admin: 200 |
| `/admin/content` | 307 | owner: 307, admin: 307 |
| `/admin/curricula` | 307 | owner: 307, admin: 307 |
| `/admin/enrollments` | 307 | owner: 307, admin: 307 |
| `/admin/finance` | 307 | owner: 200, admin: 200 |
| `/admin/group-requests` | 307 | owner: 200, admin: 200 |
| `/admin/integrations` | 307 | owner: 200, admin: 200 |
| `/admin/learn/[courseId]` | 307 | owner: 307, admin: 307 |
| `/admin/permissions` | 307 | owner: 200, admin: 200 |
| `/admin/schedule` | 307 | owner: 200, admin: 200 |
| `/admin/settings` | 307 | owner: 200, admin: 200 |
| `/admin/teacher-applications` | 307 | owner: 200, admin: 200 |
| `/admin/teachers` | 307 | owner: 200, admin: 200 |
| `/admin/team` | 307 | owner: 307, admin: 307 |
| `/admin/users` | 307 | owner: 307, admin: 307 |
| `/api/chat-attachment` | 404 | Pending |
| `/contact` | 200 | Pending |
| `/courses` | 200 | Pending |
| `/courses/[courseId]` | 404 | Pending |
| `/courses/[courseId]/lessons` | 404 | Pending |
| `/customer-service` | 307 | customer_service: 200 |
| `/customer-service/activity` | 307 | customer_service: 200 |
| `/customer-service/requests` | 307 | customer_service: 200 |
| `/dashboards` | 307 | Pending |
| `/exam-management` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/exams` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/exams/[attempt]` | 307 | Pending |
| `/faq` | 200 | Pending |
| `/finance` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/grades/[gradeId]` | 200 | Pending |
| `/groups` | 200 | Pending |
| `/home-2` | 200 | Pending |
| `/lessons/[lessonId]` | 307 | Pending |
| `/login` | 200 | Pending |
| `/manager` | 307 | manager: 200 |
| `/manager/activity` | 307 | manager: 307 |
| `/manager/requests` | 307 | manager: 200 |
| `/manager/team` | 307 | manager: 307 |
| `/messages` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/notifications` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/owner` | 307 | owner: 200 |
| `/parent` | 307 | parent1: 200 |
| `/parent/admin-chat` | 307 | parent1: 200 |
| `/parent/assignments` | 307 | parent1: 200 |
| `/parent/attendance` | 307 | parent1: 200 |
| `/parent/courses` | 307 | parent1: 200 |
| `/parent/courses/[childId]` | 307 | parent1: 307 |
| `/parent/help` | 307 | parent1: 307 |
| `/parent/learn/[courseId]` | 307 | parent1: 307 |
| `/parent/progress` | 307 | parent1: 200 |
| `/parent/schedule` | 307 | parent1: 200 |
| `/pricing` | 200 | Pending |
| `/register` | 200 | Pending |
| `/reports` | 307 | owner: 200, admin: 200, manager: 200, customer_service: 200, support: 200, teacher: 200, student1: 200, parent1: 200 |
| `/reset-password` | 200 | Pending |
| `/search` | 200 | Pending |
| `/stages` | 200 | Pending |
| `/stages/[stageId]` | 200 | Pending |
| `/student` | 307 | student1: 200 |
| `/student/admin-chat` | 307 | student1: 200 |
| `/student/assignments` | 307 | student1: 200 |
| `/student/attendance` | 307 | student1: 200 |
| `/student/chat` | 307 | student1: 200 |
| `/student/courses` | 307 | student1: 200 |
| `/student/help` | 307 | student1: 307 |
| `/student/learn/[courseId]` | 307 | student1: 307 |
| `/student/library` | 307 | student1: 307 |
| `/student/progress` | 307 | student1: 200 |
| `/student/schedule` | 307 | student1: 200 |
| `/student/subscriptions` | 307 | student1: 307 |
| `/subjects` | 200 | Pending |
| `/subjects/[subjectId]` | 200 | Pending |
| `/support` | 307 | support: 200 |
| `/support/activity` | 307 | support: 200 |
| `/support/requests` | 307 | support: 200 |
| `/teacher` | 307 | teacher: 200 |
| `/teacher/admin-chat` | 307 | teacher: 200 |
| `/teacher/assignments` | 307 | teacher: 200 |
| `/teacher/attendance` | 307 | teacher: 200 |
| `/teacher/chat` | 307 | teacher: 200 |
| `/teacher/content` | 307 | teacher: 307 |
| `/teacher/courses` | 307 | teacher: 200 |
| `/teacher/finance` | 307 | teacher: 200 |
| `/teacher/groups` | 307 | teacher: 200 |
| `/teacher/learn/[courseId]` | 307 | teacher: 307 |
| `/teacher/profile` | 307 | teacher: 200 |
| `/teacher/progress` | 307 | teacher: 200 |
| `/teacher/reviews` | 307 | teacher: 200 |
| `/teacher/schedule` | 307 | teacher: 200 |
| `/teacher/sessions` | 307 | teacher: 200 |
| `/teachers` | 200 | Pending |
| `/teachers/[teacherId]` | 404 | Pending |
| `/teachers/apply` | 200 | Pending |
| `/teachers/track` | 200 | Pending |
| `/track-request` | 307 | Pending |
| `/workspace/[role]/[area]` | 307 | Pending |

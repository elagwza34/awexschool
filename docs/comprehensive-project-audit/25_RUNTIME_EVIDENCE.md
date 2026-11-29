# Runtime evidence

Isolated production-mode preview with guest sessions and no live data service. Dynamic route IDs are synthetic examples. A status code does not establish control behavior or persistence.

## Guest route probes

| Template | Request | HTTP | Redirect |
|---|---|---|---|
| / | / | 200 |  |
| /account | /account | 307 | /login |
| /account/callback | /account/callback | 307 | http://127.0.0.1:3000/account?message=callback |
| /admin | /admin | 307 | /login?next=%2Fadmin |
| /admin/assignments | /admin/assignments | 307 | /login?next=%2Fadmin%2Fassignments |
| /admin/catalog | /admin/catalog | 307 | /login?next=%2Fadmin%2Fcatalog |
| /admin/chat | /admin/chat | 307 | /login?next=%2Fadmin%2Fchat |
| /admin/content | /admin/content | 307 | /account?message=section-unavailable&portal=admin |
| /admin/curricula | /admin/curricula | 307 | /account?message=section-unavailable&portal=admin |
| /admin/enrollments | /admin/enrollments | 307 | /account?message=section-unavailable&portal=admin |
| /admin/finance | /admin/finance | 307 | /login?next=%2Fadmin%2Ffinance |
| /admin/group-requests | /admin/group-requests | 307 | /login?next=%2Fadmin%2Fgroup-requests |
| /admin/integrations | /admin/integrations | 307 | /login?next=%2Fadmin%2Fintegrations |
| /admin/learn/[courseId] | /admin/learn/00000000-0000-4000-8000-000000000001 | 307 | /account?message=section-unavailable&portal=admin |
| /admin/permissions | /admin/permissions | 307 | /login?next=%2Fadmin%2Fpermissions |
| /admin/schedule | /admin/schedule | 307 | /login?next=%2Fadmin%2Fschedule |
| /admin/settings | /admin/settings | 307 | /login?next=%2Fadmin%2Fsettings |
| /admin/teacher-applications | /admin/teacher-applications | 307 | /login?next=%2Fadmin%2Fteacher-applications |
| /admin/teachers | /admin/teachers | 307 | /login?next=%2Fadmin%2Fteachers |
| /admin/team | /admin/team | 307 | /account?message=section-unavailable&portal=admin |
| /admin/users | /admin/users | 307 | /account?message=section-unavailable&portal=admin |
| /api/chat-attachment | /api/chat-attachment | 404 |  |
| /contact | /contact | 200 |  |
| /courses | /courses | 200 |  |
| /courses/[courseId] | /courses/00000000-0000-4000-8000-000000000001 | 404 |  |
| /courses/[courseId]/lessons | /courses/00000000-0000-4000-8000-000000000001/lessons | 404 |  |
| /customer-service | /customer-service | 307 | /login?next=%2Fcustomer-service |
| /customer-service/activity | /customer-service/activity | 307 | /login?next=%2Fcustomer-service%2Factivity |
| /customer-service/requests | /customer-service/requests | 307 | /login?next=%2Fcustomer-service%2Frequests |
| /dashboards | /dashboards | 307 | /account |
| /exam-management | /exam-management | 307 | /login?next=%2Fexam-management |
| /exams | /exams | 307 | /login?next=%2Fexams |
| /exams/[attempt] | /exams/00000000-0000-4000-8000-000000000001 | 307 | /login?next=%2Fexams%2F00000000-0000-4000-8000-000000000001 |
| /faq | /faq | 200 |  |
| /finance | /finance | 307 | /login?next=%2Ffinance |
| /grades/[gradeId] | /grades/00000000-0000-4000-8000-000000000001 | 200 |  |
| /groups | /groups | 200 |  |
| /home-2 | /home-2 | 200 |  |
| /lessons/[lessonId] | /lessons/00000000-0000-4000-8000-000000000001 | 307 | /courses |
| /login | /login | 200 |  |
| /manager | /manager | 307 | /login?next=%2Fmanager |
| /manager/activity | /manager/activity | 307 | /account?message=section-unavailable&portal=manager |
| /manager/requests | /manager/requests | 307 | /login?next=%2Fmanager%2Frequests |
| /manager/team | /manager/team | 307 | /account?message=section-unavailable&portal=manager |
| /messages | /messages | 307 | /login?next=%2Fmessages |
| /notifications | /notifications | 307 | /login?next=%2Fnotifications |
| /owner | /owner | 307 | /login?next=%2Fowner |
| /parent | /parent | 307 | /login?next=%2Fparent |
| /parent/admin-chat | /parent/admin-chat | 307 | /login?next=%2Fparent%2Fadmin-chat |
| /parent/assignments | /parent/assignments | 307 | /login?next=%2Fparent%2Fassignments |
| /parent/attendance | /parent/attendance | 307 | /login?next=%2Fparent%2Fattendance |
| /parent/courses | /parent/courses | 307 | /login?next=%2Fparent%2Fcourses |
| /parent/courses/[childId] | /parent/courses/00000000-0000-4000-8000-000000000001 | 307 | /account?message=section-unavailable&portal=parent |
| /parent/help | /parent/help | 307 | /account?message=section-unavailable&portal=parent |
| /parent/learn/[courseId] | /parent/learn/00000000-0000-4000-8000-000000000001 | 307 | /account?message=section-unavailable&portal=parent |
| /parent/progress | /parent/progress | 307 | /login?next=%2Fparent%2Fprogress |
| /parent/schedule | /parent/schedule | 307 | /login?next=%2Fparent%2Fschedule |
| /pricing | /pricing | 200 |  |
| /register | /register | 200 |  |
| /reports | /reports | 307 | /login?next=%2Freports |
| /reset-password | /reset-password | 200 |  |
| /search | /search | 200 |  |
| /stages | /stages | 200 |  |
| /stages/[stageId] | /stages/00000000-0000-4000-8000-000000000001 | 200 |  |
| /student | /student | 307 | /login?next=%2Fstudent |
| /student/admin-chat | /student/admin-chat | 307 | /login?next=%2Fstudent%2Fadmin-chat |
| /student/assignments | /student/assignments | 307 | /login?next=%2Fstudent%2Fassignments |
| /student/attendance | /student/attendance | 307 | /login?next=%2Fstudent%2Fattendance |
| /student/chat | /student/chat | 307 | /login?next=%2Fstudent%2Fchat |
| /student/courses | /student/courses | 307 | /login?next=%2Fstudent%2Fcourses |
| /student/help | /student/help | 307 | /account?message=section-unavailable&portal=student |
| /student/learn/[courseId] | /student/learn/00000000-0000-4000-8000-000000000001 | 307 | /account?message=section-unavailable&portal=student |
| /student/library | /student/library | 307 | /account?message=section-unavailable&portal=student |
| /student/progress | /student/progress | 307 | /login?next=%2Fstudent%2Fprogress |
| /student/schedule | /student/schedule | 307 | /login?next=%2Fstudent%2Fschedule |
| /student/subscriptions | /student/subscriptions | 307 | /account?message=section-unavailable&portal=student |
| /subjects | /subjects | 200 |  |
| /subjects/[subjectId] | /subjects/00000000-0000-4000-8000-000000000001 | 200 |  |
| /support | /support | 307 | /login?next=%2Fsupport |
| /support/activity | /support/activity | 307 | /login?next=%2Fsupport%2Factivity |
| /support/requests | /support/requests | 307 | /login?next=%2Fsupport%2Frequests |
| /teacher | /teacher | 307 | /login?next=%2Fteacher |
| /teacher/admin-chat | /teacher/admin-chat | 307 | /login?next=%2Fteacher%2Fadmin-chat |
| /teacher/assignments | /teacher/assignments | 307 | /login?next=%2Fteacher%2Fassignments |
| /teacher/attendance | /teacher/attendance | 307 | /login?next=%2Fteacher%2Fattendance |
| /teacher/chat | /teacher/chat | 307 | /login?next=%2Fteacher%2Fchat |
| /teacher/content | /teacher/content | 307 | /account?message=section-unavailable&portal=teacher |
| /teacher/courses | /teacher/courses | 307 | /login?next=%2Fteacher%2Fcourses |
| /teacher/finance | /teacher/finance | 307 | /login?next=%2Fteacher%2Ffinance |
| /teacher/groups | /teacher/groups | 307 | /login?next=%2Fteacher%2Fgroups |
| /teacher/learn/[courseId] | /teacher/learn/00000000-0000-4000-8000-000000000001 | 307 | /account?message=section-unavailable&portal=teacher |
| /teacher/profile | /teacher/profile | 307 | /login?next=%2Fteacher%2Fprofile |
| /teacher/progress | /teacher/progress | 307 | /login?next=%2Fteacher%2Fprogress |
| /teacher/reviews | /teacher/reviews | 307 | /login?next=%2Fteacher%2Freviews |
| /teacher/schedule | /teacher/schedule | 307 | /login?next=%2Fteacher%2Fschedule |
| /teacher/sessions | /teacher/sessions | 307 | /login?next=%2Fteacher%2Fsessions |
| /teachers | /teachers | 200 |  |
| /teachers/[teacherId] | /teachers/00000000-0000-4000-8000-000000000001 | 404 |  |
| /teachers/apply | /teachers/apply | 200 |  |
| /teachers/track | /teachers/track | 200 |  |
| /track-request | /track-request | 307 | /contact |
| /workspace/[role]/[area] | /workspace/student/progress | 307 | /account?message=section-unavailable&portal=workspace |

## Guest Chromium responsive and axe evidence

| Requested | Rendered | Viewport | Document width | Locale | Axe results |
|---|---|---|---|---|---|
| / | / | 320 | 320 | ar/rtl | 0 violations |
| /login | /login | 320 | 320 | ar/rtl | 0 violations |
| /register | /register | 320 | 320 | ar/rtl | 0 violations |
| /courses | /courses | 320 | 320 | ar/rtl | 0 violations |
| /groups | /groups | 320 | 320 | ar/rtl | 0 violations |
| /teachers/apply | /teachers/apply | 320 | 320 | ar/rtl | 0 violations |
| /messages | /login | 320 | 320 | ar/rtl | 0 violations |
| / | / | 375 | 375 | ar/rtl | Unscanned |
| /login | /login | 375 | 375 | ar/rtl | Unscanned |
| /register | /register | 375 | 375 | ar/rtl | Unscanned |
| /courses | /courses | 375 | 375 | ar/rtl | Unscanned |
| /groups | /groups | 375 | 375 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 375 | 375 | ar/rtl | Unscanned |
| /messages | /login | 375 | 375 | ar/rtl | Unscanned |
| / | / | 390 | 390 | ar/rtl | Unscanned |
| /login | /login | 390 | 390 | ar/rtl | Unscanned |
| /register | /register | 390 | 390 | ar/rtl | Unscanned |
| /courses | /courses | 390 | 390 | ar/rtl | Unscanned |
| /groups | /groups | 390 | 390 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 390 | 390 | ar/rtl | Unscanned |
| /messages | /login | 390 | 390 | ar/rtl | Unscanned |
| / | / | 768 | 768 | ar/rtl | Unscanned |
| /login | /login | 768 | 768 | ar/rtl | Unscanned |
| /register | /register | 768 | 768 | ar/rtl | Unscanned |
| /courses | /courses | 768 | 768 | ar/rtl | Unscanned |
| /groups | /groups | 768 | 768 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 768 | 768 | ar/rtl | Unscanned |
| /messages | /login | 768 | 768 | ar/rtl | Unscanned |
| / | / | 1024 | 1024 | ar/rtl | Unscanned |
| /login | /login | 1024 | 1024 | ar/rtl | Unscanned |
| /register | /register | 1024 | 1024 | ar/rtl | Unscanned |
| /courses | /courses | 1024 | 1024 | ar/rtl | Unscanned |
| /groups | /groups | 1024 | 1024 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 1024 | 1024 | ar/rtl | Unscanned |
| /messages | /login | 1024 | 1024 | ar/rtl | Unscanned |
| / | / | 1280 | 1280 | ar/rtl | Unscanned |
| /login | /login | 1280 | 1280 | ar/rtl | Unscanned |
| /register | /register | 1280 | 1280 | ar/rtl | Unscanned |
| /courses | /courses | 1280 | 1280 | ar/rtl | Unscanned |
| /groups | /groups | 1280 | 1280 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 1280 | 1280 | ar/rtl | Unscanned |
| /messages | /login | 1280 | 1280 | ar/rtl | Unscanned |
| / | / | 1440 | 1440 | ar/rtl | 0 violations |
| /login | /login | 1440 | 1440 | ar/rtl | 0 violations |
| /register | /register | 1440 | 1440 | ar/rtl | 0 violations |
| /courses | /courses | 1440 | 1440 | ar/rtl | 0 violations |
| /groups | /groups | 1440 | 1440 | ar/rtl | 0 violations |
| /teachers/apply | /teachers/apply | 1440 | 1440 | ar/rtl | 0 violations |
| /messages | /login | 1440 | 1440 | ar/rtl | 0 violations |
| / | / | 1920 | 1920 | ar/rtl | Unscanned |
| /login | /login | 1920 | 1920 | ar/rtl | Unscanned |
| /register | /register | 1920 | 1920 | ar/rtl | Unscanned |
| /courses | /courses | 1920 | 1920 | ar/rtl | Unscanned |
| /groups | /groups | 1920 | 1920 | ar/rtl | Unscanned |
| /teachers/apply | /teachers/apply | 1920 | 1920 | ar/rtl | Unscanned |
| /messages | /login | 1920 | 1920 | ar/rtl | Unscanned |

## Chromium lab performance

Fresh context per observation, local server with warmed application, no network or CPU throttling. TTFB is responseStart since navigation began. Values are lab measurements and do not characterize production field performance. Image bytes include resources observed by the load measurement.

| Route | Width | HTTP | TTFB ms | Load ms | Script bytes | CSS bytes | Image bytes |
|---|---|---|---|---|---|---|---|
| / | 390 | 200 | 29 | 362 | 191933 | 22814 | 117782 |
| /home-2 | 390 | 200 | 34 | 200 | 179607 | 13266 | 5246 |
| /courses | 390 | 200 | 23 | 153 | 178921 | 12182 | 5246 |
| /login | 390 | 200 | 20 | 144 | 192264 | 12182 | 5246 |
| / | 1440 | 200 | 17 | 812 | 191933 | 22814 | 260080 |
| /home-2 | 1440 | 200 | 18 | 192 | 179607 | 13266 | 5246 |
| /courses | 1440 | 200 | 14 | 130 | 178921 | 12182 | 5246 |
| /login | 1440 | 200 | 11 | 123 | 192264 | 12182 | 5246 |

## Interpreting route status

The guest sweep returned 19 HTTP 200s, 79 redirects and four HTTP 404s. The 404 rows are the disabled attachment endpoint and three synthetic detail lookups for unavailable data. The sweep recorded initial response and redirect header. It did not walk every redirect chain or infer an authenticated result.

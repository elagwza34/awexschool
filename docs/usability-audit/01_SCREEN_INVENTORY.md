# جرد الشاشات والمكونات

اكتُشف 115 ملف page.tsx في src/app. يشمل نطاق اللوحات 87 قالب مسار في (portals) وaccount، منها 74 مباشرة للأدوار و13 مشتركة أو ديناميكية أو للتحويل. لا يمثل /owner دورًا؛ يحوّل إلى /admin. استُبعدت الصفحات العامة وبيئة visual-qa. اختُبرت خمسة مجالات لـ /workspace/[role]/[area] بكل دور. لا تعني التحويلات وجود شاشة إضافية. حالات الاستعلام والفروع الشرطية ليست صفحات مستقلة.

| الدور | قوالب خاصة | زيارات | نفس المسار | تحويلات | فحوص axe |
| --- | --- | --- | --- | --- | --- |
| الإدارة | 28 | 45 | 29 | 16 | 45 |
| المدير | 5 | 16 | 8 | 8 | 16 |
| المدرس | 11 | 23 | 15 | 8 | 23 |
| الطالب | 10 | 22 | 15 | 7 | 22 |
| ولي الأمر | 12 | 22 | 13 | 9 | 22 |
| خدمة العملاء | 4 | 12 | 6 | 6 | 12 |
| الدعم | 4 | 12 | 6 | 6 | 12 |

## مصدر كل مسار

| المسار | ملف Next | التبعيات مع التخطيطات | حالات المتصفح |
| --- | --- | --- | --- |
| /account | src/app/account/page.tsx | 163 | 7 |
| /admin | src/app/(portals)/admin/page.tsx | 93 | 1 |
| /customer-service | src/app/(portals)/customer-service/page.tsx | 82 | 1 |
| /exam-management | src/app/(portals)/exam-management/page.tsx | 69 | 3 |
| /exams | src/app/(portals)/exams/page.tsx | 69 | 2 |
| /finance | src/app/(portals)/finance/page.tsx | 125 | 3 |
| /manager | src/app/(portals)/manager/page.tsx | 67 | 1 |
| /messages | src/app/(portals)/messages/page.tsx | 74 | 7 |
| /notifications | src/app/(portals)/notifications/page.tsx | 62 | 7 |
| /owner | src/app/(portals)/owner/page.tsx | 62 | 1 |
| /parent | src/app/(portals)/parent/page.tsx | 88 | 1 |
| /reports | src/app/(portals)/reports/page.tsx | 66 | 2 |
| /student | src/app/(portals)/student/page.tsx | 94 | 1 |
| /support | src/app/(portals)/support/page.tsx | 82 | 1 |
| /teacher | src/app/(portals)/teacher/page.tsx | 148 | 1 |
| /account/google | src/app/account/google/page.tsx | 68 | 1 |
| /account/mfa | src/app/account/mfa/page.tsx | 43 | 1 |
| /account/teacher | src/app/account/teacher/page.tsx | 77 | 1 |
| /admin/approvals | src/app/(portals)/admin/approvals/page.tsx | 65 | 1 |
| /admin/assignments | src/app/(portals)/admin/assignments/page.tsx | 82 | 1 |
| /admin/attendance | src/app/(portals)/admin/attendance/page.tsx | 98 | 1 |
| /admin/catalog | src/app/(portals)/admin/catalog/page.tsx | 105 | 1 |
| /admin/chat | src/app/(portals)/admin/chat/page.tsx | 74 | 1 |
| /admin/content | src/app/(portals)/admin/content/page.tsx | 79 | 1 |
| /admin/curricula | src/app/(portals)/admin/curricula/page.tsx | 79 | 1 |
| /admin/enrollments | src/app/(portals)/admin/enrollments/page.tsx | 79 | 1 |
| /admin/finance | src/app/(portals)/admin/finance/page.tsx | 90 | 1 |
| /admin/group-requests | src/app/(portals)/admin/group-requests/page.tsx | 175 | 1 |
| /admin/groups | src/app/(portals)/admin/groups/page.tsx | 175 | 1 |
| /admin/integrations | src/app/(portals)/admin/integrations/page.tsx | 69 | 1 |
| /admin/people | src/app/(portals)/admin/people/page.tsx | 175 | 6 |
| /admin/permissions | src/app/(portals)/admin/permissions/page.tsx | 66 | 1 |
| /admin/remedial-classes | src/app/(portals)/admin/remedial-classes/page.tsx | 92 | 1 |
| /admin/schedule | src/app/(portals)/admin/schedule/page.tsx | 94 | 1 |
| /admin/search | src/app/(portals)/admin/search/page.tsx | 175 | 1 |
| /admin/service | src/app/(portals)/admin/service/page.tsx | 175 | 1 |
| /admin/settings | src/app/(portals)/admin/settings/page.tsx | 85 | 1 |
| /admin/structure | src/app/(portals)/admin/structure/page.tsx | 175 | 1 |
| /admin/system | src/app/(portals)/admin/system/page.tsx | 175 | 1 |
| /admin/teacher-applications | src/app/(portals)/admin/teacher-applications/page.tsx | 64 | 1 |
| /admin/teachers | src/app/(portals)/admin/teachers/page.tsx | 64 | 1 |
| /admin/team | src/app/(portals)/admin/team/page.tsx | 77 | 1 |
| /admin/users | src/app/(portals)/admin/users/page.tsx | 81 | 1 |
| /customer-service/activity | src/app/(portals)/customer-service/activity/page.tsx | 81 | 1 |
| /customer-service/remedial-classes | src/app/(portals)/customer-service/remedial-classes/page.tsx | 91 | 1 |
| /customer-service/requests | src/app/(portals)/customer-service/requests/page.tsx | 81 | 1 |
| /exams/[attempt] | src/app/(portals)/exams/[attempt]/page.tsx | 64 | 1 |
| /manager/activity | src/app/(portals)/manager/activity/page.tsx | 78 | 1 |
| /manager/remedial-classes | src/app/(portals)/manager/remedial-classes/page.tsx | 91 | 1 |
| /manager/requests | src/app/(portals)/manager/requests/page.tsx | 79 | 2 |
| /manager/team | src/app/(portals)/manager/team/page.tsx | 78 | 1 |
| /parent/admin-chat | src/app/(portals)/parent/admin-chat/page.tsx | 80 | 1 |
| /parent/assignments | src/app/(portals)/parent/assignments/page.tsx | 94 | 1 |
| /parent/attendance | src/app/(portals)/parent/attendance/page.tsx | 87 | 1 |
| /parent/children | src/app/(portals)/parent/children/page.tsx | 92 | 1 |
| /parent/courses | src/app/(portals)/parent/courses/page.tsx | 88 | 1 |
| /parent/help | src/app/(portals)/parent/help/page.tsx | 88 | 1 |
| /parent/progress | src/app/(portals)/parent/progress/page.tsx | 108 | 1 |
| /parent/remedial-classes | src/app/(portals)/parent/remedial-classes/page.tsx | 109 | 1 |
| /parent/schedule | src/app/(portals)/parent/schedule/page.tsx | 100 | 1 |
| /student/assessments | src/app/(portals)/student/assessments/page.tsx | 79 | 2 |
| /student/attendance | src/app/(portals)/student/attendance/page.tsx | 85 | 1 |
| /student/courses | src/app/(portals)/student/courses/page.tsx | 90 | 1 |
| /student/groups | src/app/(portals)/student/groups/page.tsx | 90 | 1 |
| /student/remedial-classes | src/app/(portals)/student/remedial-classes/page.tsx | 87 | 1 |
| /student/reports | src/app/(portals)/student/reports/page.tsx | 93 | 1 |
| /student/schedule | src/app/(portals)/student/schedule/page.tsx | 90 | 1 |
| /student/subscriptions | src/app/(portals)/student/subscriptions/page.tsx | 70 | 1 |
| /student/support | src/app/(portals)/student/support/page.tsx | 74 | 1 |
| /support/activity | src/app/(portals)/support/activity/page.tsx | 81 | 1 |
| /support/remedial-classes | src/app/(portals)/support/remedial-classes/page.tsx | 91 | 1 |
| /support/requests | src/app/(portals)/support/requests/page.tsx | 81 | 1 |
| /teacher/assignments | src/app/(portals)/teacher/assignments/page.tsx | 147 | 1 |
| /teacher/attendance | src/app/(portals)/teacher/attendance/page.tsx | 147 | 1 |
| /teacher/courses | src/app/(portals)/teacher/courses/page.tsx | 147 | 1 |
| /teacher/finance | src/app/(portals)/teacher/finance/page.tsx | 147 | 1 |
| /teacher/groups | src/app/(portals)/teacher/groups/page.tsx | 147 | 1 |
| /teacher/help | src/app/(portals)/teacher/help/page.tsx | 147 | 1 |
| /teacher/inbox | src/app/(portals)/teacher/inbox/page.tsx | 147 | 1 |
| /teacher/progress | src/app/(portals)/teacher/progress/page.tsx | 147 | 1 |
| /teacher/remedial-classes | src/app/(portals)/teacher/remedial-classes/page.tsx | 147 | 1 |
| /teacher/sessions | src/app/(portals)/teacher/sessions/page.tsx | 147 | 1 |
| /admin/learn/[courseId] | src/app/(portals)/admin/learn/[courseId]/page.tsx | 77 | 1 |
| /parent/courses/[childId] | src/app/(portals)/parent/courses/[childId]/page.tsx | 79 | 1 |
| /parent/learn/[courseId] | src/app/(portals)/parent/learn/[courseId]/page.tsx | 82 | 1 |
| /workspace/[role]/[area] | src/app/(portals)/workspace/[role]/[area]/page.tsx | 85 | 35 |
| /admin/attendance/sessions/[sessionId] | src/app/(portals)/admin/attendance/sessions/[sessionId]/page.tsx | 72 | 1 |

## ما وصل إليه كل حساب

يشير عدد عناصر التحكم إلى الروابط والأزرار وحقول الإدخال المرئية داخل main بعرض 1440. العنوان عنوان الصفحة أو حالة التحويل. اختُبرت روابط غير صالحة عمدًا لحالات الخطأ.

| الدور | الطلب | المسار النهائي | العنوان أو الحالة | عناصر التحكم | تبويبات 375 |
| --- | --- | --- | --- | --- | --- |
| الإدارة | /admin | /admin | نظرة عامة على المنصة | 25 | 0 |
| الإدارة | /admin/approvals | /admin | تحويل | 25 | 0 |
| الإدارة | /admin/assignments | /admin/assignments | الاختبارات والواجبات | 1 | 0 |
| الإدارة | /admin/attendance | /admin/attendance | الحضور والغياب | 12 | 2 |
| الإدارة | /admin/attendance/sessions/[sessionId] | /admin/attendance/sessions/30000000-0000-4000-8000-000000000002 | تفاصيل حضور الحصة | 1 | 0 |
| الإدارة | /admin/catalog | /admin/catalog | إدارة المقررات | 70 | 2 |
| الإدارة | /admin/chat | /admin/chat | شات الإدارة | 19 | 1 |
| الإدارة | /admin/content | /account | تحويل | 10 | 0 |
| الإدارة | /admin/curricula | /account | تحويل | 10 | 0 |
| الإدارة | /admin/enrollments | /account | تحويل | 10 | 0 |
| الإدارة | /admin/finance | /admin/finance | المدرسين | 5 | 1 |
| الإدارة | /admin/group-requests | /admin/group-requests | المجموعات التعليمية | 3 | 1 |
| الإدارة | /admin/groups | /admin/groups | المجموعات التعليمية | 14 | 1 |
| الإدارة | /admin/integrations | /admin/integrations | ربط Meet وZoom | 0 | 0 |
| الإدارة | /admin/learn/[courseId] | /account | تحويل | 10 | 0 |
| الإدارة | /admin/people | /admin/people | إدارة المستخدمين | 32 | 2 |
| الإدارة | /admin/permissions | /admin/permissions | إدارة صلاحيات الأدوار | 4 | 0 |
| الإدارة | /admin/remedial-classes | /admin/remedial-classes | فصول التقوية | 1 | 0 |
| الإدارة | /admin/schedule | /admin/schedule | الجدول الأسبوعي | 0 | 0 |
| الإدارة | /admin/search | /admin/search | البحث في الإدارة | 2 | 0 |
| الإدارة | /admin/service | /admin/service | دعم العملاء | 18 | 1 |
| الإدارة | /admin/settings | /admin/settings | إعدادات المنصة | 9 | 0 |
| الإدارة | /admin/structure | /admin/structure | الهيكل التعليمي | 16 | 1 |
| الإدارة | /admin/system | /admin/system | حالة النظام | 0 | 0 |
| الإدارة | /admin/teacher-applications | /admin/people | تحويل | 38 | 3 |
| الإدارة | /admin/teachers | /admin/people | تحويل | 40 | 2 |
| الإدارة | /admin/team | /account | تحويل | 10 | 0 |
| الإدارة | /admin/users | /account | تحويل | 10 | 0 |
| الإدارة | /account?portal=admin | /account | حساب Fixture | 10 | 0 |
| الإدارة | /messages | /messages | المحادثات | 14 | 1 |
| الإدارة | /notifications | /account | تحويل | 10 | 0 |
| الإدارة | /owner | /admin | تحويل | 25 | 0 |
| الإدارة | /workspace/admin/content | /account | تحويل | 10 | 0 |
| الإدارة | /workspace/admin/curricula | /account | تحويل | 10 | 0 |
| الإدارة | /workspace/admin/users | /account | تحويل | 10 | 0 |
| الإدارة | /workspace/admin/group-chat | /account | تحويل | 10 | 0 |
| الإدارة | /workspace/admin/group-requests | /account | تحويل | 10 | 0 |
| الإدارة | /reports | /reports | تقارير النشاط | 11 | 0 |
| الإدارة | /finance | /finance | إدارة الاشتراكات | 4 | 1 |
| الإدارة | /exam-management | /exam-management | إدارة الاختبارات والتقارير | 6 | 1 |
| الإدارة | /admin/people?tab=teacher | /admin/people | إدارة المستخدمين | 40 | 2 |
| الإدارة | /admin/people?tab=student | /admin/people | إدارة المستخدمين | 32 | 2 |
| الإدارة | /admin/people?tab=parent | /admin/people | إدارة المستخدمين | 27 | 1 |
| الإدارة | /admin/people?tab=teacher&view=applications | /admin/people | إدارة المستخدمين | 38 | 3 |
| الإدارة | /admin/people?tab=teacher&view=reviews | /admin/people | إدارة المستخدمين | 45 | 2 |
| خدمة العملاء | /customer-service | /customer-service | نظرة عامة · خدمة العملاء | 2 | 0 |
| خدمة العملاء | /customer-service/activity | /customer-service/activity | سجل النشاط | 0 | 0 |
| خدمة العملاء | /customer-service/remedial-classes | /customer-service/remedial-classes | فصول التقوية | 0 | 0 |
| خدمة العملاء | /customer-service/requests | /customer-service/requests | متابعة الطلبات · خدمة العملاء | 5 | 0 |
| خدمة العملاء | /account?portal=customer_service | /account | حساب Fixture | 2 | 0 |
| خدمة العملاء | /messages | /messages | المحادثات | 9 | 1 |
| خدمة العملاء | /notifications | /account | تحويل | 2 | 0 |
| خدمة العملاء | /workspace/customer_service/content | /account | تحويل | 2 | 0 |
| خدمة العملاء | /workspace/customer_service/curricula | /account | تحويل | 2 | 0 |
| خدمة العملاء | /workspace/customer_service/users | /account | تحويل | 2 | 0 |
| خدمة العملاء | /workspace/customer_service/group-chat | /account | تحويل | 2 | 0 |
| خدمة العملاء | /workspace/customer_service/group-requests | /account | تحويل | 2 | 0 |
| المدير | /manager | /manager | الطلبات المصعّدة إليّ | 3 | 0 |
| المدير | /manager/activity | /account | تحويل | 2 | 0 |
| المدير | /manager/remedial-classes | /manager/remedial-classes | فصول التقوية | 0 | 0 |
| المدير | /manager/requests | /manager/requests | متابعة الطلبات · مدير | 2 | 0 |
| المدير | /manager/team | /account | تحويل | 2 | 0 |
| المدير | /account?portal=manager | /account | حساب Fixture | 2 | 0 |
| المدير | /messages | /messages | المحادثات | 9 | 1 |
| المدير | /notifications | /account | تحويل | 2 | 0 |
| المدير | /workspace/manager/content | /account | تحويل | 2 | 0 |
| المدير | /workspace/manager/curricula | /account | تحويل | 2 | 0 |
| المدير | /workspace/manager/users | /account | تحويل | 2 | 0 |
| المدير | /workspace/manager/group-chat | /account | تحويل | 2 | 0 |
| المدير | /workspace/manager/group-requests | /account | تحويل | 2 | 0 |
| المدير | /exam-management | /exam-management | إدارة الاختبارات والتقارير | 5 | 1 |
| المدير | /reports | /reports | تقارير النشاط | 11 | 0 |
| المدير | /manager/requests?status=new | /manager/requests | متابعة الطلبات · مدير | 3 | 0 |
| ولي الأمر | /parent | /parent | نظرة عامة | 17 | 2 |
| ولي الأمر | /parent/admin-chat | /messages | تحويل | 10 | 1 |
| ولي الأمر | /parent/assignments | /parent/assignments | الاختبارات والواجبات | 3 | 0 |
| ولي الأمر | /parent/attendance | /parent/attendance | الحضور والغياب | 3 | 0 |
| ولي الأمر | /parent/children | /parent/children | أبنائي | 39 | 2 |
| ولي الأمر | /parent/courses | /parent/courses | مقررات الطالب | 9 | 0 |
| ولي الأمر | /parent/courses/[childId] | /parent/courses | تحويل | 9 | 0 |
| ولي الأمر | /parent/help | /parent/help | المساعدة والدعم | 10 | 1 |
| ولي الأمر | /parent/learn/[courseId] | /account | تحويل | 7 | 0 |
| ولي الأمر | /parent/progress | /parent/progress | التقارير والتقدم الأكاديمي | 14 | 0 |
| ولي الأمر | /parent/remedial-classes | /parent/remedial-classes | فصول التقوية | 0 | 0 |
| ولي الأمر | /parent/schedule | /parent/schedule | الجدول الأسبوعي | 11 | 1 |
| ولي الأمر | /account?portal=parent | /account | حساب Fixture | 7 | 0 |
| ولي الأمر | /messages | /messages | المحادثات | 10 | 1 |
| ولي الأمر | /notifications | /account | تحويل | 7 | 0 |
| ولي الأمر | /workspace/parent/content | /account | تحويل | 7 | 0 |
| ولي الأمر | /workspace/parent/curricula | /account | تحويل | 7 | 0 |
| ولي الأمر | /workspace/parent/users | /account | تحويل | 7 | 0 |
| ولي الأمر | /workspace/parent/group-chat | /account | تحويل | 7 | 0 |
| ولي الأمر | /workspace/parent/group-requests | /account | تحويل | 7 | 0 |
| ولي الأمر | /finance?tab=orders | /finance | إدارة الاشتراكات | 18 | 1 |
| ولي الأمر | /exams | /exams | الاختبارات والنتائج | 0 | 0 |
| الطالب | /student | /student | لوحة الطالب | 7 | 0 |
| الطالب | /student/assessments | /student/assessments | الاختبارات والواجبات | 1 | 0 |
| الطالب | /student/attendance | /student/attendance | الحضور والغياب | 3 | 0 |
| الطالب | /student/courses | /student/courses | مقرراتي | 3 | 1 |
| الطالب | /student/groups | /student/groups | مجموعاتي | 5 | 0 |
| الطالب | /student/remedial-classes | /student/remedial-classes | فصول التقوية | 1 | 0 |
| الطالب | /student/reports | /student/reports | التقارير والتقدم الأكاديمي | 3 | 0 |
| الطالب | /student/schedule | /student/schedule | الجدول والحصص | 8 | 1 |
| الطالب | /student/subscriptions | /student/subscriptions | الحجز والاشتراكات | 1 | 0 |
| الطالب | /student/support | /student/support | المساعدة والدعم | 10 | 1 |
| الطالب | /account?portal=student | /account | حساب Fixture | 16 | 1 |
| الطالب | /messages | /messages | المحادثات | 10 | 1 |
| الطالب | /notifications | /account | تحويل | 16 | 1 |
| الطالب | /workspace/student/content | /account | تحويل | 16 | 1 |
| الطالب | /workspace/student/curricula | /account | تحويل | 16 | 1 |
| الطالب | /workspace/student/users | /account | تحويل | 16 | 1 |
| الطالب | /workspace/student/group-chat | /account | تحويل | 16 | 1 |
| الطالب | /workspace/student/group-requests | /account | تحويل | 16 | 1 |
| الطالب | /exams | /exams | الاختبارات والنتائج | 4 | 0 |
| الطالب | /exams/[attempt] | /exams/30000000-0000-4000-8000-000000000002 | غير متاح | 2 | 0 |
| الطالب | /finance | /account | تحويل | 16 | 1 |
| الطالب | /student/assessments?assignment=invalid | /student/assessments | الاختبارات والواجبات | 2 | 0 |
| الدعم | /support | /support | نظرة عامة · دعم العملاء | 2 | 0 |
| الدعم | /support/activity | /support/activity | سجل النشاط | 0 | 0 |
| الدعم | /support/remedial-classes | /support/remedial-classes | فصول التقوية | 0 | 0 |
| الدعم | /support/requests | /support/requests | طلبات دعم العملاء · دعم العملاء | 5 | 0 |
| الدعم | /account?portal=support | /account | حساب Fixture | 2 | 0 |
| الدعم | /messages | /messages | المحادثات | 9 | 1 |
| الدعم | /notifications | /account | تحويل | 2 | 0 |
| الدعم | /workspace/support/content | /account | تحويل | 2 | 0 |
| الدعم | /workspace/support/curricula | /account | تحويل | 2 | 0 |
| الدعم | /workspace/support/users | /account | تحويل | 2 | 0 |
| الدعم | /workspace/support/group-chat | /account | تحويل | 2 | 0 |
| الدعم | /workspace/support/group-requests | /account | تحويل | 2 | 0 |
| المدرس | /teacher | /teacher | لوحة المدرس | 13 | 0 |
| المدرس | /teacher/assignments | /teacher/assignments | الاختبارات والواجبات | 9 | 1 |
| المدرس | /teacher/attendance | /teacher/attendance | الحضور والغياب | 4 | 0 |
| المدرس | /teacher/courses | /teacher/courses | مقرراتي | 8 | 1 |
| المدرس | /teacher/finance | /teacher/finance | المستحقات المالية | 5 | 0 |
| المدرس | /teacher/groups | /teacher/groups | مجموعاتي | 5 | 0 |
| المدرس | /teacher/help | /teacher/help | المساعدة والدعم | 9 | 1 |
| المدرس | /teacher/inbox | /teacher/inbox | المحادثات | 9 | 1 |
| المدرس | /teacher/progress | /teacher/progress | تقدم الطلاب | 1 | 0 |
| المدرس | /teacher/remedial-classes | /teacher/remedial-classes | فصول التقوية | 14 | 0 |
| المدرس | /teacher/sessions | /teacher/sessions | الجدول والحصص | 11 | 1 |
| المدرس | /account?portal=teacher | /account | حساب Fixture | 23 | 0 |
| المدرس | /messages | /teacher/inbox | تحويل | 9 | 1 |
| المدرس | /notifications | /account | تحويل | 23 | 0 |
| المدرس | /workspace/teacher/content | /account | تحويل | 23 | 0 |
| المدرس | /workspace/teacher/curricula | /account | تحويل | 23 | 0 |
| المدرس | /workspace/teacher/users | /account | تحويل | 23 | 0 |
| المدرس | /workspace/teacher/group-chat | /account | تحويل | 23 | 0 |
| المدرس | /workspace/teacher/group-requests | /account | تحويل | 23 | 0 |
| المدرس | /exam-management | /exam-management | غير متاح | 2 | 0 |
| المدرس | /account/teacher | /teacher | تحويل | 13 | 0 |
| المدرس | /account/mfa | /account/mfa | التحقق بخطوتين | 1 | 0 |
| المدرس | /account/google | /account/google | تعذّر استكمال التسجيل | 1 | 0 |

## جرد المصدر

تتبع تحليل استيرادات TypeScript المحلية وتخطيطات المسارات 501 ملفًا، منها 342 ملف TSX. شمل أيضًا ملفات عرض اللوحات خارج التبعيات المباشرة. الأرقام مواضع JSX مباشرة، وليست أعداد عناصر منشورة أو فروعًا اجتازت اختبارًا. أسماء التبويبات أدناه للعناوين النصية الثابتة فقط.

| المكوّن | نماذج | مدخلات | جداول | صفوف تبويب | نوافذ | قوائم | ملفات | إعلان | تسميات ثابتة |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| src/app/(portals)/admin/approvals/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/assignments/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/attendance/page.tsx | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 1 | أقسام الحضور، نطاق تاريخ الحضور |
| src/app/(portals)/admin/attendance/sessions/[sessionId]/page.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/app/(portals)/admin/catalog/page.tsx | 4 | 7 | 0 | 2 | 3 | 0 | 1 | 5 | أقسام المقررات، مسارات المقررات المنشورة |
| src/app/(portals)/admin/chat/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/content/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/curricula/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/enrollments/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/finance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/group-requests/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/groups/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/integrations/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/learn/[courseId]/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/people/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/permissions/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/app/(portals)/admin/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/schedule/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/search/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/service/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/settings/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/structure/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/system/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/teacher-applications/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/teachers/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/team/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/admin/users/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/customer-service/activity/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/customer-service/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/customer-service/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/customer-service/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/customer-service/requests/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/exam-management/page.tsx | 7 | 30 | 0 | 1 | 0 | 3 | 0 | 2 | أقسام إدارة الاختبارات |
| src/app/(portals)/exams/[attempt]/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/exams/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/finance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/manager/activity/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/manager/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/manager/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/manager/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/manager/requests/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/app/(portals)/manager/team/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/messages/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/app/(portals)/notifications/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/owner/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/admin-chat/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/assignments/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/attendance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/children/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/courses/[childId]/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/courses/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/help/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/learn/[courseId]/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/progress/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/parent/schedule/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/reports/page.tsx | 1 | 6 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/app/(portals)/student/assessments/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/attendance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/courses/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/groups/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/reports/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/schedule/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/subscriptions/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/student/support/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/support/activity/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/support/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/support/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/support/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/support/requests/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/assignments/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/attendance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/courses/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/finance/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/groups/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/help/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/inbox/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/progress/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/remedial-classes/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/teacher/sessions/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/(portals)/workspace/[role]/[area]/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/account/google/page.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/account/mfa/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/account/page.tsx | 5 | 7 | 0 | 0 | 0 | 6 | 0 | 5 |  |
| src/app/account/teacher/page.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/app/layout.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/account-status-control.tsx | 2 | 6 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/add-user-dialog.tsx | 1 | 4 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/admin-data-table.tsx | 0 | 6 | 1 | 1 | 1 | 1 | 0 | 3 | حالة الطلب |
| src/dashboards/admin/components/admin-overview-links.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/admin-permissions.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/admin-records.tsx | 0 | 4 | 1 | 0 | 1 | 1 | 0 | 2 |  |
| src/dashboards/admin/components/admin-schedule-tabs.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | أقسام الجدول |
| src/dashboards/admin/components/admin-tab-nav.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/admin-users-workspace.tsx | 1 | 3 | 0 | 1 | 1 | 0 | 0 | 2 | أدوار الحسابات |
| src/dashboards/admin/components/delete-user-control.tsx | 1 | 5 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/directory-details.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/admin/components/overview/admin-overview-dashboard.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/dashboards/admin/components/overview/area-chart.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/dashboard-date-filter.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/dashboard-empty-state.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/dashboard-error-state.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/admin/components/overview/dashboard-header.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/dashboard-kpi-card.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/dashboard-kpi-grid.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/management-overview-card.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/management-overview-grid.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/pending-requests-panel.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/platform-performance-panel.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | مؤشرات الأداء |
| src/dashboards/admin/components/overview/quick-actions-panel.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/overview/recent-activity-panel.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/structure-manager.tsx | 3 | 11 | 0 | 0 | 2 | 0 | 1 | 1 |  |
| src/dashboards/admin/components/subject-fields.tsx | 0 | 10 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/components/team-management.tsx | 1 | 5 | 0 | 0 | 1 | 0 | 0 | 3 |  |
| src/dashboards/admin/pages/admin-module.tsx | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 5 |  |
| src/dashboards/admin/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/pages/remedial-classes/index.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/admin/pages/student-accounts.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 2 | أقسام الطلاب |
| src/dashboards/admin/pages/teacher-accounts.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/dashboards/admin/pages/teacher-applications.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 2 |  |
| src/dashboards/customer-service/components/customer-service-workspace.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/dashboards/customer-service/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/manager/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/parent/components/parent-child-courses.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/parent/components/parent-child-picker.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | اختيار الابن |
| src/dashboards/parent/pages/overview.tsx | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 7 |  |
| src/dashboards/shared/dashboard-calendar.tsx | 0 | 5 | 0 | 1 | 1 | 0 | 0 | 2 | طريقة عرض الكالندر |
| src/dashboards/shared/dashboard-panels.tsx | 0 | 3 | 2 | 0 | 0 | 1 | 0 | 1 |  |
| src/dashboards/shared/dashboard-view.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/interactive-workspaces.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/live-guardian-selection.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/shared/live-operations-section.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/dashboards/shared/live-progress.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/dashboards/shared/management-header.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/operations-overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/permissions-context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/portal-shell.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/shared/preview-context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/shared/remedial-classes-page.tsx | 7 | 15 | 0 | 0 | 0 | 1 | 0 | 5 |  |
| src/dashboards/shared/role-week-calendar.tsx | 0 | 3 | 0 | 1 | 1 | 0 | 0 | 2 | طريقة عرض الكالندر |
| src/dashboards/shared/staff-workspace.tsx | 2 | 5 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/dashboards/student/pages/attendance.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/dashboards/student/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/dashboards/student/pages/remedial-classes.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/student/pages/study.tsx | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 2 | فترة الدراسة |
| src/dashboards/student/pages/subscriptions.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/student/study-list.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/support/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/teacher/pages/applicant.tsx | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/teacher/pages/availability.tsx | 2 | 3 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/dashboards/teacher/pages/overview.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/dashboards/teacher/pages/workspace.tsx | 4 | 15 | 0 | 2 | 0 | 1 | 0 | 7 | أقسام التكليفات، أيام الحصص |
| src/dashboards/teacher/presentation.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/dashboards/teacher/teacher-shell.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/assignments/admin-assignment-card.tsx | 4 | 4 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/features/assignments/admin-assignment-create-dialog.tsx | 1 | 4 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/features/assignments/assignment-notice.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/assignments/homework-exception.tsx | 1 | 3 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/assignments/homework-review.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/assignments/live-assignments.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |  |
| src/features/assignments/revisions.tsx | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/assignments/student-answer.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/attendance/admin-rules.tsx | 1 | 3 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/attendance/components/AttendanceKPICard.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/attendance/components/AttendanceKPIGrid.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/attendance/components/AttendanceOverviewCard.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/attendance/components/AttendanceReportsPanel.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/attendance/components/AttendanceSessionsTable.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/attendance/components/AttendanceStatusBadge.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/attendance/components/AttendanceStudentsTable.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/attendance/components/AttendanceTeachersTable.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/attendance/instruction-form.tsx | 1 | 6 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/attendance/live-attendance.tsx | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/attendance/teacher-review.tsx | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 7 |  |
| src/features/auth/auth-card.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/auth/authenticator.tsx | 1 | 3 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/auth/form-controls.tsx | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/auth/google-account-setup.tsx | 2 | 7 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/auth/social-links-settings.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/catalog/edition-editor.tsx | 2 | 18 | 0 | 1 | 0 | 0 | 2 | 5 | خطوات إعداد المقرر |
| src/features/catalog/edition-workspace.tsx | 0 | 3 | 0 | 0 | 0 | 2 | 0 | 3 |  |
| src/features/catalog/guardian-course-list.tsx | 0 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/catalog/lesson-material.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/catalog/my-courses.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |  |
| src/features/catalog/student-video.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/chat/attachment.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 1 | 2 |  |
| src/features/chat/group-workspace.tsx | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 2 |  |
| src/features/content/context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/content/editor.tsx | 1 | 14 | 0 | 0 | 1 | 2 | 0 | 1 |  |
| src/features/content/fields.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/content/preview.tsx | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/content/reader.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/content/workspace.tsx | 1 | 8 | 0 | 0 | 2 | 0 | 0 | 2 |  |
| src/features/enrollments/account-editor.tsx | 1 | 3 | 0 | 0 | 1 | 0 | 0 | 2 |  |
| src/features/enrollments/admin-groups-manager.tsx | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 3 |  |
| src/features/enrollments/admin-learning-groups.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/enrollments/closure-form.tsx | 1 | 6 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/enrollments/context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/enrollments/family-documents.tsx | 1 | 3 | 0 | 0 | 0 | 0 | 1 | 1 |  |
| src/features/enrollments/family-links.tsx | 3 | 8 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/enrollments/family-panel.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/enrollments/group-allocation.tsx | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 4 |  |
| src/features/enrollments/guardian-access.tsx | 1 | 6 | 0 | 0 | 0 | 1 | 0 | 4 |  |
| src/features/enrollments/guardian-actions.tsx | 1 | 8 | 0 | 0 | 0 | 2 | 0 | 1 |  |
| src/features/enrollments/guardian-exams.tsx | 1 | 2 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/enrollments/guardian-exit.tsx | 2 | 7 | 0 | 0 | 0 | 2 | 0 | 2 |  |
| src/features/enrollments/join-requests.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/enrollments/learner-record.tsx | 1 | 16 | 0 | 0 | 0 | 1 | 1 | 1 |  |
| src/features/enrollments/live-group-editor.tsx | 1 | 10 | 0 | 0 | 1 | 0 | 0 | 1 |  |
| src/features/enrollments/student-display-name.tsx | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/enrollments/teacher-parent-queue.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/enrollments/transfer-terms.tsx | 1 | 3 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/enrollments/verified-contact.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/enrollments/workspace.tsx | 3 | 13 | 0 | 1 | 1 | 0 | 0 | 9 | إدارة الارتباطات |
| src/features/exams/attempt.tsx | 0 | 2 | 0 | 1 | 0 | 0 | 0 | 2 | أسئلة الاختبار |
| src/features/exams/bank-form.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/exams/grading-options.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/exams/learner-exams.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/exams/question-editor.tsx | 0 | 9 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/exams/review-form.tsx | 1 | 5 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/exams/review-queue.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/exams/teacher-assessments.tsx | 2 | 19 | 0 | 0 | 0 | 2 | 0 | 4 |  |
| src/features/finance/family-balances.tsx | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/finance/family-cart.tsx | 2 | 3 | 0 | 0 | 0 | 2 | 0 | 1 |  |
| src/features/finance/family-stages.tsx | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/finance/finance-workspace.tsx | 1 | 22 | 0 | 1 | 0 | 1 | 0 | 13 | أقسام التبويب |
| src/features/finance/guardian-handoff.tsx | 1 | 2 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/finance/operation-form.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/finance/payment-form.tsx | 1 | 3 | 0 | 0 | 0 | 0 | 1 | 2 |  |
| src/features/finance/period-reconciliation.tsx | 1 | 3 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/finance/refund-panel.tsx | 0 | 9 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/finance/remedial-fee.tsx | 1 | 5 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/report-permissions.tsx | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/settlement-queue.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/finance/sibling-settings.tsx | 1 | 5 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/subject-plan.tsx | 1 | 9 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/teacher-agreements.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/finance/term-form.tsx | 1 | 16 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/transfer-form.tsx | 1 | 7 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/finance/transfer-statement.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/integrations/meetings/provider-reviews.tsx | 1 | 5 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/integrations/meetings/recordings.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/integrations/meetings/teacher-join.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/integrations/meetings/zoom-connection-form.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/messaging/inbox-provider.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/messaging/message-report.tsx | 2 | 2 | 0 | 0 | 0 | 2 | 0 | 3 |  |
| src/features/messaging/message-shortcut.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/messaging/message-workspace.tsx | 4 | 10 | 0 | 1 | 0 | 2 | 1 | 10 | تصفية المحادثات |
| src/features/messaging/notification-menu.tsx | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/messaging/notifications.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/messaging/review-form.tsx | 1 | 3 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/messaging/review-queue.tsx | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 |  |
| src/features/remedial-classes/booking-panel.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/remedial-classes/evaluation-form.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/remedial-classes/evaluations.tsx | 0 | 12 | 0 | 0 | 0 | 3 | 0 | 3 |  |
| src/features/remedial-classes/guardian-recommendations.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/remedial-classes/remedial-class-form-dialog.tsx | 1 | 11 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/features/remedial-classes/session-schedule.tsx | 2 | 6 | 0 | 0 | 0 | 2 | 0 | 2 |  |
| src/features/remedial-classes/session-selection.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/remedial-classes/teacher-proposal.tsx | 1 | 8 | 0 | 0 | 0 | 1 | 0 | 4 |  |
| src/features/reporting/calendar-download.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/reporting/family-archive.tsx | 0 | 4 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/reporting/family-report.tsx | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/reporting/family-schedule.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/reporting/guardian-export.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/reporting/indicator-settings.tsx | 1 | 2 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/reporting/learner-periods.tsx | 0 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/reporting/print-report.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/sessions/session-editor.tsx | 1 | 7 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/sessions/session-management.tsx | 0 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |  |
| src/features/sessions/session-requests.tsx | 3 | 9 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/sessions/student-conflict.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/support/help-articles.tsx | 1 | 4 | 0 | 0 | 0 | 2 | 0 | 2 |  |
| src/features/support/request-replies.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/support/requester-wait.tsx | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/support/resolution.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/support/service-controls.tsx | 4 | 20 | 0 | 0 | 0 | 3 | 0 | 3 |  |
| src/features/support/staff-context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/academic-request.tsx | 1 | 7 | 0 | 0 | 0 | 1 | 0 | 1 |  |
| src/features/teachers/admin-teachers-nav.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/admin-teachers-roster.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/applicant-dashboard.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/application-fields.tsx | 0 | 19 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/applications-context.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/completion.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/correction-panel.tsx | 1 | 7 | 0 | 0 | 0 | 2 | 0 | 1 |  |
| src/features/teachers/document-field.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 1 | 2 |  |
| src/features/teachers/document-preview.tsx | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 |  |
| src/features/teachers/educational-name.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/evidence-list.tsx | 2 | 2 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/teachers/intake-form.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/teachers/intake-panels.tsx | 0 | 11 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/teachers/intro-video.tsx | 0 | 1 | 0 | 0 | 0 | 0 | 1 | 2 |  |
| src/features/teachers/introduction/dashboard.tsx | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 3 |  |
| src/features/teachers/introduction/player.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/introduction/review-controls.tsx | 2 | 9 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/teachers/introduction/teacher-panel.tsx | 0 | 4 | 0 | 0 | 0 | 1 | 1 | 2 |  |
| src/features/teachers/operation-form.tsx | 1 | 11 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/teachers/operation-history.tsx | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/teachers/profile-decision-form.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/profile-details.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/profile-form.tsx | 1 | 11 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/profile-review.tsx | 1 | 7 | 1 | 0 | 0 | 0 | 1 | 2 |  |
| src/features/teachers/qualification-review.tsx | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |  |
| src/features/teachers/qualification-upload.tsx | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/report-export.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/features/teachers/required-progress.tsx | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |  |
| src/features/teachers/review-form.tsx | 1 | 4 | 0 | 0 | 0 | 1 | 0 | 2 |  |
| src/features/teachers/review-steps.tsx | 0 | 1 | 0 | 1 | 0 | 1 | 0 | 1 |  |
| src/features/teachers/teacher-application-time.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/features/teachers/teacher-contact.tsx | 0 | 2 | 0 | 0 | 0 | 0 | 1 | 1 |  |
| src/features/teachers/teacher-onboarding-dialog.tsx | 1 | 8 | 0 | 0 | 1 | 0 | 0 | 1 |  |
| src/features/teachers/teacher-reviews.tsx | 0 | 10 | 0 | 0 | 0 | 0 | 1 | 1 |  |
| src/shared/components/course-cover-link.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/demo-dialog.tsx | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/shared/components/layout/dashboard-header.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/layout/live-portal-navigation.tsx | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/layout/mobile-navigation-drawer.tsx | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| src/shared/components/layout/portal-boundary.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/layout/portal-metrics.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/layout/site-header.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/live-teacher-photo.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/published-course-card.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/shared.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/statement-export.tsx | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |  |
| src/shared/components/teacher-avatar.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/ui/button.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/ui/dialog.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/ui/records.tsx | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 1 |  |
| src/shared/components/ui/scrollable-tabs.tsx | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |  |
| src/shared/components/ui/tabs.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| src/shared/components/whatsapp-phone.tsx | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |

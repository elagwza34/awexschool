# توحيد تنقل لوحات LiveSchool

## النطاق

كان تنقل الإدارة والمدير وخدمة العملاء والدعم أفقيًا على الهاتف. استخدمت اللوحات الأكاديمية الثلاث درجًا خاصًا بها، وكان تنقل الموظفين على الحاسوب أفقيًا أيضًا. بعض التبويبات التفّت على أكثر من سطر أو بقي الاختيار خارج الجزء المرئي عند فتح رابط مباشر.

- يعرض LivePortalNavigation وAcademicShell نفس روابط الدور في الشريط الجانبي وفي MobileNavigationDrawer. يبدأ عرض الشريط الجانبي عند 64rem، أي 1024px بالإعداد الافتراضي. تبقى روابط الطالب المختار وتبديل الدور كما هي.
- يستخدم الدرج dialog الأصلي لعزل التركيز وإعادته بعد الإغلاق. يُقفل تمرير الخلفية أثناء الفتح فقط. يتابع تغيّر المسار والاستعلام والعرض، ويُراعى تفضيل تقليل الحركة.
- يراقب ScrollableTabs تغيّر الاختيار وأبعاد الأزرار. يُحسب فرق موضع التبويب وحدود الصف ويُمرّر الصف وحده. يظل اختيار الرابط أو الحالة بيد الصفحة. تُفعّل آلية التمرير في TabsList عند طلبها داخل اللوحات.
- تشمل المعالجة تبويبات الإدارة والطلاب والطلبات والمقررات والمسارات والحضور والفترة والجدول والمستخدمين والربط ومؤشرات الأداء والمالية والاختبارات وفترة الدراسة وتصفية المحادثات.
- لم تتغير المسارات أو الصلاحيات أو استعلامات البيانات أو سياسات Supabase. لم تُنفّذ ترحيلات أو معاملات مالية. تظل المرحلة 02.4 معلّقة.

## صور المقارنة

صور «قبل» من أرشيف الاختبارات المحلية للمشروع في docs/teacher-dashboard-v2/screenshots/v21 بعرض 375 بكسل. صور «بعد» والدرج من حسابات الاختبار الاصطناعية المحلية بنفس العرض. تختلف بيانات بعض اللقطات وارتفاعها. [التبويب الأخير بعد فتح رابطه على عرض 320](catalog.png).

| اللوحة | قبل | بعد | القائمة |
|---|---|---|---|
| الإدارة | [قبل](before-admin.png) | [بعد](after-admin.png) | [الدرج](drawer-admin.png) |
| المدير | [قبل](before-manager.png) | [بعد](after-manager.png) | [الدرج](drawer-manager.png) |
| المدرس | [قبل](before-teacher.png) | [بعد](after-teacher.png) | [الدرج](drawer-teacher.png) |
| الطالب | [قبل](before-student.png) | [بعد](after-student.png) | [الدرج](drawer-student.png) |
| ولي الأمر | [قبل](before-parent.png) | [بعد](after-parent.png) | [الدرج](drawer-parent.png) |
| خدمة العملاء | [قبل](before-customer_service.png) | [بعد](after-customer_service.png) | [الدرج](drawer-customer_service.png) |
| الدعم | [قبل](before-support.png) | [بعد](after-support.png) | [الدرج](drawer-support.png) |

## نتائج الاختبار المحلي

بلغت المصفوفة 168 حالة للصفحات الرئيسية. اختُبرت العروض 320 و375 و390 و414 و768 و1024 و1440 و1920 بكسل. استُخدم ارتفاع 375 بكسل عند عرض 768 لاختبار الوضع الأفقي. الأرقام أدناه تجمع نتائج التشغيل وإعادات الاختبار، ولا تعني أن كل مسار فرعي اختُبر على كل متصفح.

| اللوحة | Chromium | Firefox | WebKit |
|---|---|---|---|
| الإدارة | 8/8 | 8/8 | 8/8 |
| المدير | 8/8 | 8/8 | 8/8 |
| المدرس | 8/8 | 8/8 | 8/8 |
| الطالب | 8/8 | 8/8 | 8/8 |
| ولي الأمر | 8/8 | 8/8 | 8/8 |
| خدمة العملاء | 8/8 | 8/8 | 8/8 |
| الدعم | 8/8 | 8/8 | 8/8 |

- استُخدمت جلسات اختبار منفصلة مع محاكاة محلية لاستجابات Supabase. استُخدم منفذ بديل داخل عملية الاختبار بسبب انشغال منفذ المحاكاة الافتراضي. لا تغطي هذه الاختبارات قواعد RLS الفعلية.
- قارنت الاختبارات روابط الدرج والشريط، واختبرت تحديد الصفحة والإغلاق بالخارج وEscape وزر الإغلاق والرابط واستعادة التركيز والتمرير، ورفض المسارات المحظورة والحساب الموقوف.
- اجتازت وجهات التنقل المباشرة للأدوار السبعة قياس عرض الصفحة وصفوف التبويبات في Chromium. شمل الاختبار الإضافي التبويب الأخير في المقررات والعودة بالسجل وفتح نافذة تفاصيل الجدول وإغلاقها على المتصفحات الثلاثة. اختُبر السحب بإشارات لمس محاكية في Chromium.
- نجحت اختبارات عزل بيانات المالية والاختبارات، واختبار axe للمدرس في أربعة عروض. نجح بناء Next.js الإنتاجي بإعدادات الاختبار المحلية ومعرّف P4gS1QQBMvE_McTpy3_1C. نجح TypeScript وESLint واختبارات الوحدة الـ559.
- لإعادة الاختبار في بيئة المشروع المعزولة، يوسّع LIVESCHOOL_NAV_AUDIT=1 اختبار isolated portal boundary ليزور روابط الدور. يفعّل NAV_CAPTURE=1 حفظ الصور. لا تُستخدم هذه المجموعة ضد الإنتاج.

## قيود القبول

نجحت حالات Chromium الـ33 عبر التشغيل والإعادة. نجحت رحلة ولي الأمر الإضافية في Chromium وFirefox. في WebKit اكتملت كل خطوات اختيار الطالب والتنقل والعودة عند 375 بكسل ثم فشل شرط خلو سجل المتصفح من أخطاء التحميل المسبق. أظهر التشخيص المحلي 49 استجابة RSC برمز 200 وأربعة طلبات أُلغيت. لم تُحذف أي مطالبة بخلو السجل من الأخطاء. لا توجد أدلة كافية لتعميم النتيجة على Safari في أجهزة فعلية.

لا توجد جلسات إنتاج معزولة متاحة للأدوار السبعة. يقتصر التحقق الحي على هوية الإصدار وفحوص الزائر. تُستعاد الواجهة السابقة عند الحاجة بعكس التزام النشر وإعادة البناء عبر main دون تغيير قاعدة البيانات.

## جرد مسارات التطبيق

شملت مراجعة الشيفرة ملفات الصفحات الـ83 تحت src/app/(portals) مع تخطيط الحساب ومساحة متقدم التدريس. بعض الملفات تخص مسارات قديمة يعيد الخادم توجيهها. وجود الملف لا يمنح صلاحية الوصول إليه. لم يتغير مسار الدور المتقاعد. لم يُفعّل أي مسار معاينة مغلق.

- `/admin`، `/admin/approvals`، `/admin/assignments`، `/admin/attendance`، `/admin/attendance/sessions/[sessionId]`، `/admin/catalog`، `/admin/chat`، `/admin/content`، `/admin/curricula`، `/admin/enrollments`، `/admin/finance`، `/admin/group-requests`، `/admin/groups`، `/admin/integrations`، `/admin/learn/[courseId]`، `/admin/people`، `/admin/permissions`، `/admin/remedial-classes`، `/admin/schedule`، `/admin/search`، `/admin/service`، `/admin/settings`، `/admin/structure`، `/admin/system`، `/admin/teacher-applications`، `/admin/teachers`، `/admin/team`، `/admin/users`
- `/customer-service`، `/customer-service/activity`، `/customer-service/remedial-classes`، `/customer-service/requests`
- `/exam-management`
- `/exams`، `/exams/[attempt]`
- `/finance`
- `/manager`، `/manager/activity`، `/manager/remedial-classes`، `/manager/requests`، `/manager/team`
- `/messages`
- `/notifications`
- `/owner`
- `/parent`، `/parent/admin-chat`، `/parent/assignments`، `/parent/attendance`، `/parent/children`، `/parent/courses`، `/parent/courses/[childId]`، `/parent/help`، `/parent/learn/[courseId]`، `/parent/progress`، `/parent/remedial-classes`، `/parent/schedule`
- `/reports`
- `/student`، `/student/assessments`، `/student/attendance`، `/student/courses`، `/student/groups`، `/student/remedial-classes`، `/student/reports`، `/student/schedule`، `/student/subscriptions`، `/student/support`
- `/support`، `/support/activity`، `/support/remedial-classes`، `/support/requests`
- `/teacher`، `/teacher/assignments`، `/teacher/attendance`، `/teacher/courses`، `/teacher/finance`، `/teacher/groups`، `/teacher/help`، `/teacher/inbox`، `/teacher/progress`، `/teacher/remedial-classes`، `/teacher/sessions`
- `/workspace/[role]/[area]`

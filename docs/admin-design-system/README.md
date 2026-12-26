# نظام تصميم إدارة لايف سكول

## نطاق العمل

الجرد في [inventory.json](inventory.json) يربط ٣٥ مدخلاً للصفحات بملفاتها وتبعياتها. يتضمن ٣٣٥ ملفًا قبل التغيير. مجموعة `routes` تحدد الملف المسؤول والملفات المستوردة. مجموعة `graph` تفصّل عناصر الواجهة والنماذج والإجراءات والتبويبات وطلبات البيانات وفحوص الوصول والبحث. هذه نتائج تحليل ساكن وقد تشمل فروعًا لا تظهر معًا. لم تُحذف أي صفحة أو وحدة من الرسم بعد التعديل. زاد العدد إلى ٣٣٧ ملفًا. بقيت جميع الأسماء المرصودة لمصادر البيانات ونداءات RPC البالغ عددها ٢٦٢، وجميع إجراءات النماذج المرصودة سابقًا. لا تثبت هذه المقارنة وحدها تطابق السلوك.

## خريطة الشاشات والوظائف

| الوجهة | التغيير | الوظائف والضوابط المحفوظة |
|---|---|---|
| الرئيسية والطلبات والبحث وحالة النظام | عناوين ومسافات وبطاقات موحدة، إجمالي وترقيم موحد للبحث عبر المقررات والمجموعات | الروابط والمؤشرات ومصادر العد، المقررات المنشورة والمجموعات النشطة فقط |
| المستخدمون | جداول الحسابات والأرشيف، عداد الصفوف وشارات الحالة، مقاسات لقرارات الحساب | بيانات الاتصال، إضافة المستخدم والتعطيل والتفعيل والحذف، تصدير النطاق المصرح به وحماية آخر مسؤول |
| المدرسون والطلبات | نافذة التفاصيل ونموذج المراجعة وسجل القرارات | الخطوات الخمس الحالية تحفظ قراراتها بشكل مستقل عبر `saveReviewStep`. يظل القرار النهائي منفصلًا عن قرار كل خطوة. لا ترحيل جديد |
| مراجعات المدرسين | جداول مستقلة لإضافة دور ولي الأمر والوثائق والتخصصات والإنتاج وجهات الصرف | مراجعة تعديل الملف، المستندات وروابط التخزين المحمية، سبب القرار والتحقق من الملكية ومواعيد النفاذ. لا مراحل إضافية للقرارات الفردية |
| المقررات | جدول للمنشور والمراجعة والأرشيف والالتحاق، بحث بالمدرس والعنوان والمادة وفلتر المرحلة | المسارات والتحرير والأرشفة والحذف والتأكيدات وإدارة النسخ. يظل قبول الطلب القديم معطلًا عند غياب هوية الطالب |
| الهيكل | مراحل وصفوف ومواد، بحث بالكود والاسم وفلاتر النظام والمرحلة والصف | رفع الصور وتعديل العلاقات والحذف المقيد. تصفية المواد المرجعية في الواجهة ضمن البيانات التي كان النموذج يحتاجها |
| المجموعات وطلباتها | السعة والحجوزات والاشتراك والتوقيت والحالة، إحضار خيارات تعديل المجموعة عند الطلب | توزيع الطلاب، منع الإنشاء كما كان، صلاحية الحجز وقواعد الدفع، حضور المجموعة وروابط التحرير القديمة |
| الحضور والحصة والتقويم | ضبط عرض التبويبات، جداول بتمرير داخلي وأعمدة إجراءات ثابتة، بحث وعدد صفوف | نطاق التاريخ والمتابعة وقواعد التسجيل وتقرير الحضور والجدول وتوقيت القاهرة |
| التقوية | عداد وحجم صفحة مع فلاتر الاسم والحالة | إدارة الفصل والعضوية والتقييم والصلاحيات، بقيت شاشة الفصل المتخصصة |
| الاختبارات والواجبات | تنسيق مساحة العمل والوصول لتبويب تفويض التصحيح للمسؤول الذي كان يختار نظرة عامة | الإنشاء والتصحيح والتقارير والتحقق من الدور. محاولة اختبار الطالب ترفض حساب الإدارة المنفرد |
| المالية | جدول طلبات الدفع مع بحث بالمرجع والحالة، مستحقات الحصص ووسائل الاستلام في قوائم مستقلة | الإثبات وقرار التحصيل المستقل ومرجع التسوية. الاحتفاظ بنماذج التسعير والتقسيط والاسترداد والتحويل والمطابقة والتقارير المصرح بها |
| تقارير النشاط | حجم صفحة للمسؤول وعداد بعد تطبيق المرشحات | التواريخ والأبعاد والمقارنة والتصدير من الصفحة الحالية دون توسيع البيانات |
| خدمة العملاء | بحث بالعنوان أو مقدم الطلب أو البريد أو المعرف وترشيح حسب الحالة والفئة | أدوات الدعم والإسناد ومراجعات المحادثات وسجلات العمليات في مساحاتها |
| المحادثات والإشعارات والحساب | تطبيق التنسيق عندما تفتح الوجهة داخل مساحة الإدارة | قنوات الرسائل والقراءة والتنبيهات والجلسات دون تغيير |
| الصلاحيات والإعدادات والربط | تنسيق النماذج والبطاقات والتأكيدات | سياسات الأدوار السبعة وتفويض التقارير وربط الاجتماعات، دون تغيير بوابة القفل المستقلة أو إضافة صلاحيات |
| المسارات القديمة | متابعة الوجهة الفعلية في سجل الفحص | إبقاء تحويلات الحساب ومسارات المدرسين كما هي |

## إعادة استخدام المكونات

تبدأ مساحة العرض في `LivePortalNavigation` عند تحقق شرط مساحة الإدارة. يمر سياق `AdminDialogScope` عبر بوابات Radix حتى لا تتأثر نوافذ بقية الأدوار. تعريفات العرض في [admin-system.css](../../src/dashboards/admin/admin-system.css).

- استخدم [AdminRecords](../../src/dashboards/admin/components/admin-records.tsx) للأعمدة والخلايا والبيانات المصرح بها. وفّر لكل صف معرفًا وعنوانًا وتفاصيله وإجراءاته المسموحة. استخدم `sort` فقط عند وجود ترتيب مطابق في الخادم. يبقى `AdminDataTable` للدليل والتصدير، و`DirectoryDetails` و`ReviewSteps` للمراجعة المتخصصة.
- يعيد `AdminToolbar` و`AdminPagination` و`AdminPageSize` حالة البحث إلى العنوان. يستخدم البحث تأخير ٣٨٠ مللي ثانية ويلغي المؤقت السابق. يعيد تغيير الفلاتر الترقيم للبداية. استخدم `scope` مختلفًا لكل قائمة مستقلة. يمكن إخفاء الأعمدة الثانوية محليًا. تظهر كل الحقول عند فتح التفاصيل.
- استخدم [listWindow](../../src/dashboards/admin/components/admin-list-query.ts) مع عدد دقيق وحدود شاملة وترتيب ثابت. الافتراضي ٢٥ والخيارات ١٠ و٢٥ و٥٠ و١٠٠. لا تمرر أسماء أعمدة من الطلب إلى قاعدة البيانات. استخدم `queueWindow` على الخادم لاستجابات JSON القديمة التي لا تدعم نطاق سجلات مباشرًا. لا تحفظ بيانات حساسة في مخبأ مشترك.
- استخدم `DialogContent` بمقاس sm للقرار القصير وmd للنموذج الصغير وlg للتفاصيل وxl للسجلات المركبة. حافظ على العنوان والوصف وزر الإغلاق وعودة التركيز. يخضع إغلاق الحقول المعدلة داخل النموذج لتنبيه. لا يشمل ذلك كل انتقال خارجي أو إغلاق يفرضه التطبيق بعد إرسال ناجح.
- تبقى التقاويم والرسوم وشاشات المحادثة والتحرير المتخصص مستقلة. تتشارك الخطوط والألوان والحدود والتركيز والتباعد، وتحتفظ بفلاترها ذات الدلالة الخاصة. حالات الانتظار والأخطاء تتبع تحميل المسار الحالي، ومؤشر الانشغال والنصوص الفارغة في الجداول.

## القيم البصرية

| الخاصية | القيمة |
|---|---|
| خط النص والعناوين | الخط العربي الموروث، ١٤ بكسل للنص، ١٣ للجداول، ارتفاع السطر ١٫٦٥ |
| الحبر والخلفية والحدود | `#123e35` و`#f5f8f7` و`#dce6e2` |
| التمييز والتركيز | `#e5f4ee` و`#187757` مع اللون الأساسي الزمردي للمنصة |
| الصف والتحكم | ٤٤ و٣٨ بكسل، و٥٠ و٤٤ على الهاتف |
| الهوامش والزوايا | ١٤ إلى ٢٦ بكسل، وزوايا ١٢ للبطاقة و١٦ للنافذة |
| النوافذ | ٢٨ و٣٦ و٤٨ و٦٦ rem بعرض محدود بحجم الشاشة وتمرير داخلي |
| شارات الحالة | نجاح أخضر، انتظار كهرماني، خطأ أحمر، معلومات أزرق، محايد رمادي مع نص مقروء |

## الأمان والتحقق

لا توجد ترحيلات أو تغييرات في سياسات قاعدة البيانات أو ملفات التخزين. فحص قراءة الإنتاج أكد تفعيل RLS على ثمانية جداول تشمل المقررات والطلبات والمجموعات والصفوف والتقوية والدعم. لم تُستخدم حسابات عملاء أو مفاتيح مرتفعة الصلاحية داخل المتصفح. يراجع الخادم صلاحية الإدارة قبل تحميل خيارات تعديل المجموعة. تستمر قوائم المالية في استخدام جلسة المستخدم ودوال التفويض الحالية.

## نتائج الاختبارات وحدود التغطية

- نجحت أوامر `npm run typecheck` و`npm run lint` و`npm test` بعدد ٥٥٤ اختبارًا و`npm run build`. نجحت عقود PostgreSQL المعزولة لتسجيل المدرسين ومراجعتهم وتفعيلهم عبر `scripts/test-native-contracts.ps1 -IntakeOnly`.
- نجحت اختبارات حماية التنقل الخمسة عبر `playwright test --config tests/playwright.admin.config.ts`، ومنها فحصا axe لبوابتي الجدول والحضور.
- اختبر `node tests/admin-design-browser.mjs` نسخة البناء محليًا بحساب وبيانات مصطنعة وخادم بديل مقيد بعنوان الحلقة المحلية. جرى فحص ٧٧ حالة على ٣٧٥ و٧٦٨ و١٠٢٤ و١٤٤٠ و١٩٢٠ بكسل، منها تحويلات وحالات فارغة ومنع وصول. لم يسجل الفحص تجاوزًا أكبر من بكسل واحد بعد التعديل. اختفى تجاوز الحضور بمقدار بكسلين على الهاتف.
- نجح فتح ست نوافذ باللوحة وإغلاقها في المقاسات الخمسة وفحص التركيز واتجاه النص وحجم النافذة وثبات الإجراءات والعنوان. مر فحص axe للنوافذ الست على ١٤٤٠. تم التحقق من منع قبول هوية غير محسومة وتنبيه إغلاق نموذج الدفع وبقاء البحث عند تغيير الحجم والترتيب، وتحويل ست وجهات محمية إلى الدخول دون جلسة.
- نجح اختبار `tests/admin-people-browser.mjs` للحسابات والأرشيف والتبويبات والبحث وتغيير الصفحة ونوافذ المدرسين وحفظ خطوة واحدة مستقلة ببيانات محاكاة واستعادة موضع الجدول. حُفظت لقطات إعادة الاختبار في مجلد النتائج المحلي.
- بيانات الاختبار لا تنفذ دورة مالية حقيقية ولا تغطي كل تركيبة أدوار أو كل إجراء مدمر. لا يوجد ادعاء بقبول شامل لكل مسار حي أو اختبار قارئ شاشة يدوي. ترجع بعض الدوال القديمة JSON كاملًا للخادم قبل الترقيم. بعض شاشات التقارير والمراقبة المتخصصة تحتفظ بآلياتها الحالية. لا يتحقق فحص المتصفح بالمحاكاة من تنفيذ PostgREST الحي لكل مرشح.
- مرجع العودة للتطبيق `3bff2cbb33663c2742111ad81825dece7e4d3b4d`. لا تتطلب العودة استرجاع قاعدة البيانات. يحدد سجل إصدار Hostinger والرد النهائي بصمة النشر الفعلية.

## سجل المشاهدات

[قبل التغيير](before.json) و[بعد التغيير](after.json) يتضمنان الوجهة الفعلية وقياسات العرض. الشرطـة تعني أن المسار تحوّل أو لم تسجل له صورة مستقلة. بعض اللقطات القديمة التقطت أثناء التحميل. عينة الصلاحيات القديمة افتقدت بنية تفويض التقارير، وأضيفت في الاختبار الجديد مع حالات الأدوار الستة الأخرى. لا تُنسب هذه الفروق في بيانات التجربة إلى تعديل الواجهة.

| المسار | الوجهة أو العنوان بعد التحميل | قبل | بعد |
|---|---|---|---|
| `/admin` | نظرة عامة على المنصة | [375](before/admin-375.jpg) · [1440](before/admin-1440.jpg) | [375](after/admin-375.jpg) · [1440](after/admin-1440.jpg) |
| `/exam-management` | إدارة الاختبارات والتقارير | [375](before/exam-management-375.jpg) · [1440](before/exam-management-1440.jpg) | [375](after/exam-management-375.jpg) · [1440](after/exam-management-1440.jpg) |
| `/exams` | `/exam-management` | [375](before/exams-375.jpg) · [1440](before/exams-1440.jpg) | — |
| `/finance` | إدارة الاشتراكات | [375](before/finance-375.jpg) · [1440](before/finance-1440.jpg) | [375](after/finance-375.jpg) · [1440](after/finance-1440.jpg) |
| `/messages` | المحادثات | [375](before/messages-375.jpg) · [1440](before/messages-1440.jpg) | [375](after/messages-375.jpg) · [1440](after/messages-1440.jpg) |
| `/notifications` | `/account` | [375](before/notifications-375.jpg) · [1440](before/notifications-1440.jpg) | — |
| `/reports` | تقارير النشاط | [375](before/reports-375.jpg) · [1440](before/reports-1440.jpg) | [375](after/reports-375.jpg) · [1440](after/reports-1440.jpg) |
| `/admin/approvals` | الطلبات والموافقات | [375](before/admin-approvals-375.jpg) · [1440](before/admin-approvals-1440.jpg) | [375](after/admin-approvals-375.jpg) · [1440](after/admin-approvals-1440.jpg) |
| `/admin/assignments` | الاختبارات والواجبات | [375](before/admin-assignments-375.jpg) · [1440](before/admin-assignments-1440.jpg) | [375](after/admin-assignments-375.jpg) · [1440](after/admin-assignments-1440.jpg) |
| `/admin/attendance` | الحضور والغياب | [375](before/admin-attendance-375.jpg) · [1440](before/admin-attendance-1440.jpg) | [375](after/admin-attendance-375.jpg) · [1440](after/admin-attendance-1440.jpg) |
| `/admin/catalog` | إدارة المقررات | [375](before/admin-catalog-375.jpg) · [1440](before/admin-catalog-1440.jpg) | [375](after/admin-catalog-375.jpg) · [1440](after/admin-catalog-1440.jpg) |
| `/admin/chat` | شات الإدارة | [375](before/admin-chat-375.jpg) · [1440](before/admin-chat-1440.jpg) | [375](after/admin-chat-375.jpg) · [1440](after/admin-chat-1440.jpg) |
| `/admin/content` | `/account` | — | — |
| `/admin/curricula` | `/account` | — | — |
| `/admin/enrollments` | `/account` | — | — |
| `/admin/finance` | مستحقات المدرسين | [375](before/admin-finance-375.jpg) · [1440](before/admin-finance-1440.jpg) | [375](after/admin-finance-375.jpg) · [1440](after/admin-finance-1440.jpg) |
| `/admin/group-requests` | المجموعات التعليمية | [375](before/admin-group-requests-375.jpg) · [1440](before/admin-group-requests-1440.jpg) | [375](after/admin-group-requests-375.jpg) · [1440](after/admin-group-requests-1440.jpg) |
| `/admin/groups` | المجموعات التعليمية | [375](before/admin-groups-375.jpg) · [1440](before/admin-groups-1440.jpg) | [375](after/admin-groups-375.jpg) · [1440](after/admin-groups-1440.jpg) |
| `/admin/integrations` | ربط Meet وZoom | [375](before/admin-integrations-375.jpg) · [1440](before/admin-integrations-1440.jpg) | [375](after/admin-integrations-375.jpg) · [1440](after/admin-integrations-1440.jpg) |
| `/admin/people` | إدارة المستخدمين | [375](before/admin-people-375.jpg) · [1440](before/admin-people-1440.jpg) | [375](after/admin-people-375.jpg) · [1440](after/admin-people-1440.jpg) |
| `/admin/permissions` | إدارة صلاحيات الأدوار | [375](before/admin-permissions-375.jpg) · [1440](before/admin-permissions-1440.jpg) | [375](after/admin-permissions-375.jpg) · [1440](after/admin-permissions-1440.jpg) |
| `/admin/remedial-classes` | فصول التقوية | [375](before/admin-remedial-classes-375.jpg) · [1440](before/admin-remedial-classes-1440.jpg) | [375](after/admin-remedial-classes-375.jpg) · [1440](after/admin-remedial-classes-1440.jpg) |
| `/admin/schedule` | الجدول الأسبوعي | [375](before/admin-schedule-375.jpg) · [1440](before/admin-schedule-1440.jpg) | [375](after/admin-schedule-375.jpg) · [1440](after/admin-schedule-1440.jpg) |
| `/admin/search` | البحث في الإدارة | [375](before/admin-search-375.jpg) · [1440](before/admin-search-1440.jpg) | [375](after/admin-search-375.jpg) · [1440](after/admin-search-1440.jpg) |
| `/admin/service` | دعم العملاء | [375](before/admin-service-375.jpg) · [1440](before/admin-service-1440.jpg) | [375](after/admin-service-375.jpg) · [1440](after/admin-service-1440.jpg) |
| `/admin/settings` | إعدادات المنصة | [375](before/admin-settings-375.jpg) · [1440](before/admin-settings-1440.jpg) | [375](after/admin-settings-375.jpg) · [1440](after/admin-settings-1440.jpg) |
| `/admin/structure` | الهيكل التعليمي | [375](before/admin-structure-375.jpg) · [1440](before/admin-structure-1440.jpg) | [375](after/admin-structure-375.jpg) · [1440](after/admin-structure-1440.jpg) |
| `/admin/system` | حالة النظام | [375](before/admin-system-375.jpg) · [1440](before/admin-system-1440.jpg) | [375](after/admin-system-375.jpg) · [1440](after/admin-system-1440.jpg) |
| `/admin/teacher-applications` | `/admin/people` | [375](before/admin-teacher-applications-375.jpg) · [1440](before/admin-teacher-applications-1440.jpg) | — |
| `/admin/teachers` | `/admin/people` | [375](before/admin-teachers-375.jpg) · [1440](before/admin-teachers-1440.jpg) | — |
| `/admin/team` | `/account` | — | — |
| `/admin/users` | `/account` | — | — |
| `/exams/11111111-1111-4111-8111-111111111111` | الصفحة دي مش في الخريطة | [375](before/exams-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](before/exams-11111111-1111-4111-8111-111111111111-1440.jpg) | [375](after/exams-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](after/exams-11111111-1111-4111-8111-111111111111-1440.jpg) |
| `/admin/learn/11111111-1111-4111-8111-111111111111` | `/account` | — | — |
| `/admin/attendance/sessions/11111111-1111-4111-8111-111111111111` | حصة الرياضيات | [375](before/admin-attendance-sessions-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](before/admin-attendance-sessions-11111111-1111-4111-8111-111111111111-1440.jpg) | [375](after/admin-attendance-sessions-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](after/admin-attendance-sessions-11111111-1111-4111-8111-111111111111-1440.jpg) |
| `/admin/people?tab=student` | إدارة المستخدمين | [375](before/admin-people-tab-student-375.jpg) · [1440](before/admin-people-tab-student-1440.jpg) | [375](after/admin-people-tab-student-375.jpg) · [1440](after/admin-people-tab-student-1440.jpg) |
| `/admin/people?tab=parent` | إدارة المستخدمين | [375](before/admin-people-tab-parent-375.jpg) · [1440](before/admin-people-tab-parent-1440.jpg) | [375](after/admin-people-tab-parent-375.jpg) · [1440](after/admin-people-tab-parent-1440.jpg) |
| `/admin/people?tab=admin` | إدارة المستخدمين | [375](before/admin-people-tab-admin-375.jpg) · [1440](before/admin-people-tab-admin-1440.jpg) | [375](after/admin-people-tab-admin-375.jpg) · [1440](after/admin-people-tab-admin-1440.jpg) |
| `/admin/people?tab=teacher` | إدارة المستخدمين | [375](before/admin-people-tab-teacher-375.jpg) · [1440](before/admin-people-tab-teacher-1440.jpg) | [375](after/admin-people-tab-teacher-375.jpg) · [1440](after/admin-people-tab-teacher-1440.jpg) |
| `/admin/people?tab=archived` | إدارة المستخدمين | [375](before/admin-people-tab-archived-375.jpg) · [1440](before/admin-people-tab-archived-1440.jpg) | [375](after/admin-people-tab-archived-375.jpg) · [1440](after/admin-people-tab-archived-1440.jpg) |
| `/admin/people?tab=teacher&view=applications` | إدارة المستخدمين | [375](before/admin-people-tab-teacher-view-applications-375.jpg) · [1440](before/admin-people-tab-teacher-view-applications-1440.jpg) | [375](after/admin-people-tab-teacher-view-applications-375.jpg) · [1440](after/admin-people-tab-teacher-view-applications-1440.jpg) |
| `/admin/people?tab=teacher&view=reviews` | إدارة المستخدمين | [375](before/admin-people-tab-teacher-view-reviews-375.jpg) · [1440](before/admin-people-tab-teacher-view-reviews-1440.jpg) | [375](after/admin-people-tab-teacher-view-reviews-375.jpg) · [1440](after/admin-people-tab-teacher-view-reviews-1440.jpg) |
| `/admin/people?tab=teacher&view=cooperation` | إدارة المستخدمين | [375](before/admin-people-tab-teacher-view-cooperation-375.jpg) · [1440](before/admin-people-tab-teacher-view-cooperation-1440.jpg) | [375](after/admin-people-tab-teacher-view-cooperation-375.jpg) · [1440](after/admin-people-tab-teacher-view-cooperation-1440.jpg) |
| `/admin/people?tab=teacher&view=finance` | إدارة المستخدمين | [375](before/admin-people-tab-teacher-view-finance-375.jpg) · [1440](before/admin-people-tab-teacher-view-finance-1440.jpg) | [375](after/admin-people-tab-teacher-view-finance-375.jpg) · [1440](after/admin-people-tab-teacher-view-finance-1440.jpg) |
| `/admin/groups?tab=requests` | المجموعات التعليمية | [375](before/admin-groups-tab-requests-375.jpg) · [1440](before/admin-groups-tab-requests-1440.jpg) | [375](after/admin-groups-tab-requests-375.jpg) · [1440](after/admin-groups-tab-requests-1440.jpg) |
| `/admin/groups?tab=allocation` | المجموعات التعليمية | [375](before/admin-groups-tab-allocation-375.jpg) · [1440](before/admin-groups-tab-allocation-1440.jpg) | [375](after/admin-groups-tab-allocation-375.jpg) · [1440](after/admin-groups-tab-allocation-1440.jpg) |
| `/admin/catalog?tab=review` | إدارة المقررات | [375](before/admin-catalog-tab-review-375.jpg) · [1440](before/admin-catalog-tab-review-1440.jpg) | [375](after/admin-catalog-tab-review-375.jpg) · [1440](after/admin-catalog-tab-review-1440.jpg) |
| `/admin/catalog?tab=archived` | إدارة المقررات | [375](before/admin-catalog-tab-archived-375.jpg) · [1440](before/admin-catalog-tab-archived-1440.jpg) | [375](after/admin-catalog-tab-archived-375.jpg) · [1440](after/admin-catalog-tab-archived-1440.jpg) |
| `/admin/catalog?tab=enrollments` | إدارة المقررات | [375](before/admin-catalog-tab-enrollments-375.jpg) · [1440](before/admin-catalog-tab-enrollments-1440.jpg) | [375](after/admin-catalog-tab-enrollments-375.jpg) · [1440](after/admin-catalog-tab-enrollments-1440.jpg) |
| `/admin/catalog?track=languages` | إدارة المقررات | [375](before/admin-catalog-track-languages-375.jpg) · [1440](before/admin-catalog-track-languages-1440.jpg) | [375](after/admin-catalog-track-languages-375.jpg) · [1440](after/admin-catalog-track-languages-1440.jpg) |
| `/admin/structure?tab=grades` | الهيكل التعليمي | [375](before/admin-structure-tab-grades-375.jpg) · [1440](before/admin-structure-tab-grades-1440.jpg) | [375](after/admin-structure-tab-grades-375.jpg) · [1440](after/admin-structure-tab-grades-1440.jpg) |
| `/admin/structure?tab=subjects` | الهيكل التعليمي | [375](before/admin-structure-tab-subjects-375.jpg) · [1440](before/admin-structure-tab-subjects-1440.jpg) | [375](after/admin-structure-tab-subjects-375.jpg) · [1440](after/admin-structure-tab-subjects-1440.jpg) |
| `/admin/attendance?tab=students` | الحضور والغياب | [375](before/admin-attendance-tab-students-375.jpg) · [1440](before/admin-attendance-tab-students-1440.jpg) | [375](after/admin-attendance-tab-students-375.jpg) · [1440](after/admin-attendance-tab-students-1440.jpg) |
| `/admin/attendance?tab=teachers` | الحضور والغياب | [375](before/admin-attendance-tab-teachers-375.jpg) · [1440](before/admin-attendance-tab-teachers-1440.jpg) | [375](after/admin-attendance-tab-teachers-375.jpg) · [1440](after/admin-attendance-tab-teachers-1440.jpg) |
| `/admin/attendance?tab=rules` | الحضور والغياب | [375](before/admin-attendance-tab-rules-375.jpg) · [1440](before/admin-attendance-tab-rules-1440.jpg) | [375](after/admin-attendance-tab-rules-375.jpg) · [1440](after/admin-attendance-tab-rules-1440.jpg) |
| `/admin/attendance?tab=reports` | الحضور والغياب | [375](before/admin-attendance-tab-reports-375.jpg) · [1440](before/admin-attendance-tab-reports-1440.jpg) | [375](after/admin-attendance-tab-reports-375.jpg) · [1440](after/admin-attendance-tab-reports-1440.jpg) |
| `/exam-management?tab=exams` | إدارة الاختبارات والتقارير | [375](before/exam-management-tab-exams-375.jpg) · [1440](before/exam-management-tab-exams-1440.jpg) | [375](after/exam-management-tab-exams-375.jpg) · [1440](after/exam-management-tab-exams-1440.jpg) |
| `/exam-management?tab=grading` | إدارة الاختبارات والتقارير | [375](before/exam-management-tab-grading-375.jpg) · [1440](before/exam-management-tab-grading-1440.jpg) | [375](after/exam-management-tab-grading-375.jpg) · [1440](after/exam-management-tab-grading-1440.jpg) |
| `/exam-management?tab=reports` | إدارة الاختبارات والتقارير | [375](before/exam-management-tab-reports-375.jpg) · [1440](before/exam-management-tab-reports-1440.jpg) | [375](after/exam-management-tab-reports-375.jpg) · [1440](after/exam-management-tab-reports-1440.jpg) |
| `/exam-management?tab=permissions` | إدارة الاختبارات والتقارير | [375](before/exam-management-tab-permissions-375.jpg) · [1440](before/exam-management-tab-permissions-1440.jpg) | [375](after/exam-management-tab-permissions-375.jpg) · [1440](after/exam-management-tab-permissions-1440.jpg) |
| `/finance?tab=orders` | إدارة الاشتراكات | [375](before/finance-tab-orders-375.jpg) · [1440](before/finance-tab-orders-1440.jpg) | [375](after/finance-tab-orders-375.jpg) · [1440](after/finance-tab-orders-1440.jpg) |
| `/finance?tab=claims` | إدارة الاشتراكات | [375](before/finance-tab-claims-375.jpg) · [1440](before/finance-tab-claims-1440.jpg) | [375](after/finance-tab-claims-375.jpg) · [1440](after/finance-tab-claims-1440.jpg) |
| `/finance?tab=operations` | إدارة الاشتراكات | [375](before/finance-tab-operations-375.jpg) · [1440](before/finance-tab-operations-1440.jpg) | [375](after/finance-tab-operations-375.jpg) · [1440](after/finance-tab-operations-1440.jpg) |
| `/finance?tab=reports` | إدارة الاشتراكات | [375](before/finance-tab-reports-375.jpg) · [1440](before/finance-tab-reports-1440.jpg) | [375](after/finance-tab-reports-375.jpg) · [1440](after/finance-tab-reports-1440.jpg) |
| `/reports?domain=operations` | تقارير النشاط | [375](before/reports-domain-operations-375.jpg) · [1440](before/reports-domain-operations-1440.jpg) | [375](after/reports-domain-operations-375.jpg) · [1440](after/reports-domain-operations-1440.jpg) |
| `/reports?domain=finance` | تقارير النشاط | [375](before/reports-domain-finance-375.jpg) · [1440](before/reports-domain-finance-1440.jpg) | [375](after/reports-domain-finance-375.jpg) · [1440](after/reports-domain-finance-1440.jpg) |
| `/reports?domain=academic` | تقارير النشاط | [375](before/reports-domain-academic-375.jpg) · [1440](before/reports-domain-academic-1440.jpg) | [375](after/reports-domain-academic-375.jpg) · [1440](after/reports-domain-academic-1440.jpg) |
| `/reports?domain=executive` | تقارير النشاط | [375](before/reports-domain-executive-375.jpg) · [1440](before/reports-domain-executive-1440.jpg) | [375](after/reports-domain-executive-375.jpg) · [1440](after/reports-domain-executive-1440.jpg) |
| `/admin/search?q=QA` | البحث في الإدارة | [375](before/admin-search-q-QA-375.jpg) · [1440](before/admin-search-q-QA-1440.jpg) | [375](after/admin-search-q-QA-375.jpg) · [1440](after/admin-search-q-QA-1440.jpg) |
| `/account` | حساب إدارة المدرسة | [375](before/account-375.jpg) · [1440](before/account-1440.jpg) | [375](after/account-375.jpg) · [1440](after/account-1440.jpg) |
| `/notifications?notice=11111111-1111-4111-8111-111111111111` | إعلان إداري | [375](before/notifications-notice-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](before/notifications-notice-11111111-1111-4111-8111-111111111111-1440.jpg) | [375](after/notifications-notice-11111111-1111-4111-8111-111111111111-375.jpg) · [1440](after/notifications-notice-11111111-1111-4111-8111-111111111111-1440.jpg) |
| `/admin/permissions?role=teacher` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-teacher-375.jpg) · [1440](after/admin-permissions-role-teacher-1440.jpg) |
| `/admin/permissions?role=student` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-student-375.jpg) · [1440](after/admin-permissions-role-student-1440.jpg) |
| `/admin/permissions?role=parent` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-parent-375.jpg) · [1440](after/admin-permissions-role-parent-1440.jpg) |
| `/admin/permissions?role=manager` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-manager-375.jpg) · [1440](after/admin-permissions-role-manager-1440.jpg) |
| `/admin/permissions?role=support` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-support-375.jpg) · [1440](after/admin-permissions-role-support-1440.jpg) |
| `/admin/permissions?role=customer_service` | إدارة صلاحيات الأدوار | — | [375](after/admin-permissions-role-customer-service-375.jpg) · [1440](after/admin-permissions-role-customer-service-1440.jpg) |

### نوافذ التفاصيل

- المقرر [375](after/modal-admin-catalog-375.jpg) · [1440](after/modal-admin-catalog-1440.jpg)
- طلب الالتحاق [375](after/modal-admin-catalog-tab-enrollments-375.jpg) · [1440](after/modal-admin-catalog-tab-enrollments-1440.jpg)
- المجموعة [375](after/modal-admin-groups-375.jpg) · [1440](after/modal-admin-groups-1440.jpg)
- المرحلة [375](after/modal-admin-structure-375.jpg) · [1440](after/modal-admin-structure-1440.jpg)
- طلب الدعم [375](after/modal-admin-service-375.jpg) · [1440](after/modal-admin-service-1440.jpg)
- طلب الدفع [375](after/modal-finance-tab-claims-375.jpg) · [1440](after/modal-finance-tab-claims-1440.jpg)

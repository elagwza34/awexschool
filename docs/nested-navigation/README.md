# خريطة التنقل داخل اللوحات السبع

يعرض كل قسم أدناه عناصر القائمة الرئيسية ثم روابط الصفحات المنقولة. زر السهم مستقل عن رابط الصفحة. يحدّد المسار والاستعلام والجزء بعد علامة # الفرع النشط. يستخدم الشريط والدرج نفس المكوّن ونفس قائمة الصلاحيات. تبقى روابط التبديل بين المعلم وولي الأمر عند اجتماع الدورين.

[تعريف الوجهات](../../src/features/auth/dashboard-sections.ts) · [المكوّن المشترك](../../src/shared/components/layout/dashboard-navigation-item.tsx) · [اختبارات التصفح](../../tests/portal-fixtures.ts)

## الإدارة

نظرة عامة، المستخدمون، الهيكل، المقررات، المجموعات، التقوية، الجداول، الحضور، التكليفات، الامتحانات، المالية، المحادثات، دعم العملاء، التقارير، الفريق والصلاحيات، التكاملات، النظام، الإعدادات.

[الهاتف](./admin-375.png) · [سطح المكتب](./admin-1440.png)

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/admin/people` | الطلاب | `/admin/people?tab=student` |
| `/admin/people` | الطلاب / الحسابات | `/admin/people?tab=student&view=accounts` |
| `/admin/people` | الطلاب / طلبات التسجيل | `/admin/people?tab=student&view=registrations` |
| `/admin/people` | الطلاب / طلبات تعديل البيانات | `/admin/people?tab=student&view=changes` |
| `/admin/people` | الطلاب / ربط أولياء الأمور | `/admin/people?tab=student&view=guardians` |
| `/admin/people` | الطلاب / طلبات إغلاق الحساب | `/admin/people?tab=student&view=closures` |
| `/admin/people` | المدرسون | `/admin/people?tab=teacher` |
| `/admin/people` | المدرسون / الحسابات والملفات | `/admin/people?tab=teacher` |
| `/admin/people` | المدرسون / طلبات التقديم | `/admin/people?tab=teacher&view=applications` |
| `/admin/people` | المدرسون / تعديلات الملف والتخصصات | `/admin/people?tab=teacher&view=reviews` |
| `/admin/people` | المدرسون / إنهاء التعاون | `/admin/people?tab=teacher&view=cooperation` |
| `/admin/people` | المدرسون / المستحقات | `/finance?tab=operations` |
| `/admin/people` | أولياء الأمور | `/admin/people?tab=parent` |
| `/admin/people` | المشرفون | `/admin/people?tab=admin` |
| `/admin/people` | الأرشيف | `/admin/people?tab=archived` |
| `/admin/structure` | المراحل التعليمية | `/admin/structure?tab=stages` |
| `/admin/structure` | الصفوف الدراسية | `/admin/structure?tab=grades` |
| `/admin/structure` | المواد الدراسية | `/admin/structure?tab=subjects` |
| `/admin/catalog` | المقررات | `/admin/catalog` |
| `/admin/catalog` | المقررات / عربي | `/admin/catalog?track=arabic` |
| `/admin/catalog` | المقررات / لغات | `/admin/catalog?track=languages` |
| `/admin/catalog` | مقررات قيد المراجعة | `/admin/catalog?tab=review` |
| `/admin/catalog` | مقررات مؤرشفة | `/admin/catalog?tab=archived` |
| `/admin/catalog` | طلبات الالتحاق | `/admin/catalog?tab=enrollments` |
| `/admin/groups` | المجموعات | `/admin/groups` |
| `/admin/groups` | طلبات الانضمام | `/admin/groups?tab=requests` |
| `/admin/groups` | توزيع الطلاب | `/admin/groups?tab=allocation` |
| `/admin/schedule` | الجدول الأسبوعي | `/admin/schedule?tab=calendar` |
| `/admin/schedule` | إدارة الحصص | `/admin/schedule?tab=sessions` |
| `/admin/attendance` | قواعد الحضور والأعذار | `/admin/attendance?tab=rules&period=last30&page=1` |
| `/admin/attendance` | الحصص | `/admin/attendance?tab=sessions&period=last30&page=1` |
| `/admin/attendance` | الطلاب | `/admin/attendance?tab=students&period=last30&page=1` |
| `/admin/attendance` | المدرسون | `/admin/attendance?tab=teachers&period=last30&page=1` |
| `/admin/attendance` | التقارير | `/admin/attendance?tab=reports&period=last30&page=1` |
| `/exam-management` | نظرة عامة | `/exam-management?tab=overview` |
| `/exam-management` | إدارة الاختبارات | `/exam-management?tab=exams` |
| `/exam-management` | التصحيح والنتائج | `/exam-management?tab=grading` |
| `/exam-management` | التقارير | `/exam-management?tab=reports` |
| `/exam-management` | تفويض الصلاحيات | `/exam-management?tab=permissions` |
| `/finance` | نظرة عامة | `/finance?tab=overview` |
| `/finance` | طلبات دفع | `/finance?tab=claims` |
| `/finance` | تقارير مالية | `/finance?tab=reports` |
| `/finance` | عمليات مباشرة | `/finance?tab=operations` |
| `/admin/service` | صندوق المحادثات | `/messages` |
| `/admin/service` | تقارير العمليات | `/reports?domain=operations` |

## المدير

نظرة عامة، الطلبات، فصول التقوية، الرسائل، الاختبارات، المالية، التقارير، الحساب.

[الهاتف](./manager-375.png) · [سطح المكتب](./manager-1440.png)

تجمع القائمة القابلة للطي «الطلبات والنشاط» روابط الدور المتاحة. لا يوجد في الدعم شريط أقسام عام مستقل، وتبقى تصفية المحادثة محلية.

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/exam-management` | نظرة عامة | `/exam-management?tab=overview` |
| `/exam-management` | التقارير | `/exam-management?tab=reports` |
| `/finance` | نظرة عامة | `/finance?tab=overview` |
| `/finance` | طلبات دفع | `/finance?tab=claims` |
| `/finance` | تقارير مالية | `/finance?tab=reports` |

## المعلم

الرئيسية، المقررات، المجموعات، التقوية، الجدول، الحضور، الاختبارات والواجبات، تقدم الطلاب، المستحقات، المحادثات، المساعدة، الحساب.

[الهاتف](./teacher-375.png) · [سطح المكتب](./teacher-1440.png)

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/teacher/assignments` | الواجبات | `/teacher/assignments#homework` |
| `/teacher/assignments` | الاختبارات | `/teacher/assignments#exams` |

## الطالب

الرئيسية، المقررات، المجموعات، التقوية، الجدول، الحضور، الاختبارات والواجبات، التقارير، المحادثات، المساعدة، الحجز، الحساب.

[الهاتف](./student-375.png) · [سطح المكتب](./student-1440.png)

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/student/courses` | الحالية | `/student/courses` |
| `/student/courses` | السابقة | `/student/courses?view=previous` |
| `/account` | المدفوعات | `/account?portal=student#payments` |

## ولي الأمر

نظرة عامة، الأبناء، المقررات والمجموعات، التقوية، الجدول، الحضور، الامتحانات والواجبات، التقارير، الحجز والمدفوعات، المحادثات، المساعدة، الحساب.

[الهاتف](./parent-375.png) · [سطح المكتب](./parent-1440.png)

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/finance` | نظرة عامة | `/finance?tab=overview` |
| `/finance` | طلبات اشتراكات | `/finance?tab=orders` |

## خدمة العملاء

نظرة عامة، الطلبات، سجل النشاط، الرسائل، المالية، التقارير، الحساب.

[الهاتف](./customer_service-375.png) · [سطح المكتب](./customer_service-1440.png)

تجمع القائمة القابلة للطي «الطلبات والنشاط» روابط الدور المتاحة. لا يوجد في الدعم شريط أقسام عام مستقل، وتبقى تصفية المحادثة محلية.

| الصفحة الأم | القسم المنقول | الوجهة |
|---|---|---|
| `/finance` | نظرة عامة | `/finance?tab=overview` |
| `/finance` | طلبات دفع | `/finance?tab=claims` |

## الدعم

نظرة عامة، طلبات دعم العملاء، سجل النشاط، الرسائل، التقارير، الحساب.

[الهاتف](./support-375.png) · [سطح المكتب](./support-1440.png)

تجمع القائمة القابلة للطي «الطلبات والنشاط» روابط الدور المتاحة. لا يوجد في الدعم شريط أقسام عام مستقل، وتبقى تصفية المحادثة محلية.

## الاستثناءات والسياق

- بقيت خطوات مراجعة طلب المعلم، وخطوات إنشاء المقرر، ومحددات التقويم واليوم وفترة الحضور، وحالة الطلب، ومحاور الرسم البياني، وأسئلة الاختبار، وروابط الطفل المحدد، ومجموعات الدردشة وفلاتر المحادثات في سياقها. بقيت عدادات طلبات الطلاب في ملخص قابل للفتح.
- ظلّت صفحات المعاينة المحجوبة مثل /admin/users و/admin/enrollments خارج الشجرة. لم تُضف روابط لتجاوز حارس المسار. تحتفظ تنبيهات المعلم والإحالات القديمة بالاستعلام والمرساة. تظل روابط السجلات داخل المحتوى.
- يقتصر المدير في إدارة الامتحانات على الملخص والتقارير. النماذج والتصحيح يعتمدان على بيانات يجلبها الخادم للإدارة فقط. عند اختيار إصدار يُحفظ رقم الإصدار والمحاولة والبنك. تحتفظ التقارير المالية بالنطاق الزمني والحضور بالفترة، وتعود صفحة الحضور للأولى عند تبديل القسم.
- إدارة الحصص كانت حالة محلية. أصبح اختيارها محفوظًا في tab=sessions وظل الجدول الأسبوعي افتراضيًا. روابط المعلم إلى الواجبات والاختبارات تحتفظ بسياق المجموعة. تبقى المدفوعات مضمّنة في حساب الطالب. لا تتسع صلاحيات ولي الأمر بتغيير الروابط.

## التدقيق والرجوع

نُقلت مواضع الروابط القديمة إلى navigationMigration في مصفوفة فرع audit/phase2-interactions. يشير كل موضع إلى بديله مع حفظ الأدلة التاريخية. عناصر LSI-1534 حتى LSI-1538 تمثل الروابط والأزرار والملخصات المشتركة. بقيت نتائج سجل التفاعلات الجديدة غير معتمدة لحين تشغيل عقدها المستقل. لا يُعد عرض الصفحة إثباتًا لنجاح كل إجراء كتابة فيها.

لا تغيير في مخطط قاعدة البيانات أو آليات الدخول أو إجراءات الحفظ. يمكن عكس التزام الواجهة وإعادة النشر، والنسخة المرجعية السابقة 80bff893ca44c2fee0f3532ba637d2e638ea3b0a.

## مواضع التفاعل السابقة

| معرّف السجل السابق | مكانه الآن |
|---|---|
| LSI-0002 | الحضور والغياب |
| LSI-0015 وLSI-0016 | المقررات والمحتوى ثم مسار المقررات |
| LSI-0037 | إدارة الاختبارات حسب الصلاحية |
| LSI-0181 وLSI-0182 | الجدول الأسبوعي وإدارة الحصص |
| LSI-0183 | المستخدمون، المدرسون، الهيكل، المجموعات، روابط الخدمة |
| LSI-0267 | الطلاب ثم أحد أقسام الطلبات والحسابات |
| LSI-0402 وLSI-0403 | مقررات الطالب الحالية والسابقة |
| LSI-0946 | المالية، ومدفوعات حساب الطالب |
| SectionTabs | واجبات المعلم واختباراته بالمرساة الأصلية |

## كيفية التحقق

يحتوي tests/portal-fixtures.ts على سيناريو nested navigation لكل دور. اختُبر التوسيع والطي دون تغيير العنوان، ومحاذاة عناصر القائمة، وحالة الفرع، وإغلاق الدرج واستعادة التركيز عند 320 و375 و390 و414 و768 و1024 و1440 و1920 بكسل، مع استخدام الشريط الثابت بدءًا من 1024. نُفّذ الانتقال من الدرج ثم التحديث والرجوع والتقدم لكل دور. التقطت الصور ببيانات اختبار معزولة.

يمر اختبار nested destinations على روابط قائمة الإدارة الفرعية ويفتح كل عنوان مميز ويعيد تحميله. تتحقق عقود مستقلة من بيانات ونماذج مختارة، تشمل ارتباطات المواد ومراجعة التقديم وطلبات الطلاب وحالة الحساب والمبالغ ونطاق الدور. لم يُنفّذ كل إجراء حفظ ممكن في كل فرع، ولا يُستدل من التصفح على اعتماد جميع عمليات الكتابة.

# نظام العرض

يحافظ التصميم على Cairo واتجاه RTL ودرجات الأخضر في LiveSchool. استخدمنا أيقونات Lucide مع عناوين نصية، وخلفية فاتحة وبطاقات أصغر. تُعرض الحالات بالنص واللون معًا. تلتف القيم الطويلة، وتتحول مؤشرات العرض من أربعة أعمدة إلى اثنين. الأرقام المالية من دالتي earningTotals وmoney الحاليتين.

| الملف | المسؤولية |
|---|---|
| src/dashboards/teacher/teacher-shell.tsx وteacher.css | تخطيط خاص بالمدرس، قائمة وحوار، هيدر، حالات التركيز والطباعة |
| src/dashboards/teacher/pages/workspace.tsx | Heading وEmpty وBalances، صفوف الحصص والمؤشرات والتقارير والروابط |
| src/dashboards/teacher/records.tsx | تصفية محلية وتسع نتائج في الصفحة للمجموعات والطلاب. تبقى النماذج مركبة أثناء البحث وتبقى السجلات في الطباعة |
| src/shared/components/layout/live-portal-navigation.tsx | اختيار واجهة المدرس بعد تحديد الدور |
| src/features/catalog/edition-workspace.tsx وsrc/features/remedial-classes/teacher-proposal.tsx | ملخص النسخة وأقسام المقترح |
| src/features/attendance/teacher-review.tsx وsrc/features/messaging/message-workspace.tsx | عدادات المراجعة وعنوان الدعم وتسمية البحث |
| src/app/account/page.tsx وsrc/features/teachers/operation-form.tsx | تنظيم الحساب وتأكيد طلب إنهاء التعاون |

استُخدمت نماذج التطبيق الحالية وحالات الانتظار والتغذية الراجعة وجرس الإشعارات المشترك. لا تعديل للحسابات أو مصادر البيانات أو دوال SQL. لا تستحدث هذه التغييرات وظائف تصدير أو صلاحيات جديدة.

# 01_CONFIRMED_DEFECTS.md

سجل العيوب المؤكدة في لوجيك واجهة المستخدم (UI Logic) بعد المراجعة والتصنيف.

## تصنيف العناصر من تقرير الأخطاء الأصلي

| # | الملف | العيب | التصنيف | الحالة |
|---|-------|------|---------|--------|
| 1 | `src/features/exams/attempt.tsx` | اعتماديات غير مستقرة في useEffect | Confirmed and fixed | تم الإصلاح |
| 2 | `src/features/exams/attempt.tsx` | إعادة إنشاء المؤقت بشكل غير ضروري | Confirmed and fixed | تم الإصلاح |
| 3 | `src/features/exams/attempt.tsx` | إغلاق متقادم (stale closure) في المؤقت والمزامنة | Confirmed and fixed | تم الإصلاح |
| 4 | `src/features/exams/attempt.tsx` | طلبات مزامنة مكررة | Confirmed and fixed | تم الإصلاح |
| 5 | `src/features/exams/attempt.tsx` | موعد نهائي عتيق (stale deadline) | Confirmed and fixed | تم الإصلاح |
| 6 | `src/features/exams/attempt.tsx` | سباق بين التسليم اليدوي والتلقائي | Confirmed and fixed | تم الإصلاح |
| 7 | `src/features/exams/attempt.tsx` | إرسال مكرر (duplicate submission) | Confirmed and fixed | تم الإصلاح |
| 8 | `src/features/exams/attempt.tsx` | فقدان الإجابات المعلقة (pending answers) | Confirmed and fixed | تم الإصلاح |
| 9 | `src/features/exams/attempt.tsx` | عدم تنظيف العدادات عند فك التركيب | Confirmed and fixed | تم الإصلاح |
| 10 | `src/features/finance/payment-form.tsx` | إلغاء رابط الكائن قبل انتهاء التنزيل | Confirmed and fixed | تم الإصلاح |
| 11 | `src/features/finance/payment-form.tsx` | عدم وجود mounted guard للتحديثات غير المتزامنة | Confirmed and fixed | تم الإصلاح |
| 12 | `src/app/(portals)/admin/page.tsx` | مراجع موقعية هشة (sections[2][2]) | Confirmed and fixed | تم الإصلاح |
| 13 | `src/app/(portals)/admin/page.tsx` | مراجع موقعية هشة (ownerSections[0], [1]) | Confirmed and fixed | تم الإصلاح |
| 14 | `src/features/teachers/profile-form.tsx` | صنف اختيار الصفوف غير مضبوط (uncontrolled) | Confirmed and fixed | تم الإصلاح |
| 15 | `src/features/teachers/profile-form.tsx` | NaN في سنوات الخبرة | Confirmed and fixed | تم الإصلاح |
| 16 | `src/features/finance/workspace.tsx` | عدم مزامنة المعلم المختار مع prop | Confirmed and fixed | تم الإصلاح |
| 17 | `src/features/finance/workspace.tsx` | عداد كل 15 ثانية غير ضروري | Confirmed and fixed | تم الإصلاح (كل 60 ثانية) |
| 18 | `src/features/home/teachers-carousel.tsx` | تمرير مزدوج عند اللولب | Confirmed and fixed | تم الإصلاح |
| 19 | `src/features/home/teachers-carousel.tsx` | إغلاق متقادم في معالج التمرير | Confirmed and fixed | تم الإصلاح |
| 20 | `src/features/enrollments/student-subscriptions.tsx` | عداد كل ثانية غير ضروري | Confirmed and fixed | تم الإصلاح |
| 21 | `src/features/enrollments/student-subscriptions.tsx` | تحويل غير آمن لـ group.day | Confirmed and fixed | تم الإصلاح |
| 22 | `src/features/messaging/inbox-provider.tsx` | تسريب الحالة عبر تغيير الحساب | Confirmed and fixed | تم الإصلاح |

## ملخص
- إجمالي العيوب المؤكدة: 22
- تم إصلاحها: 22
- 잘못 الإيجابية (False positives): 0
- تحتاج أدلة إضافية: 0
- فرص تحسين: 1 (تردد العداد في مساحة المالية)
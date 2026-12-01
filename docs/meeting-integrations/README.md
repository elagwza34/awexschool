# روابط الحصص وتكاملات الاجتماعات

يمكن للإدارة إدخال رابط مشاركة HTTPS من Google Meet أو Zoom في محرر الحصة. تُحفظ بيانات الحصة والرابط في معاملة واحدة من manage_class_session_with_meeting، باستخدام manage_class_session الحالي للتحقق من الدور وتعارض الوقت. في الجدول الأسبوعي للطالب والمدرس يظهر رابط داخلي للتحقق. class_session_join_url يعرض الرابط خلال وقت الحصة المجدولة للمدرس المعيّن أو لطالب في العضوية الحالية والقائمة المجمدة. لا يُمنح ولي الأمر رابطًا تلقائيًا. حق الدخول داخل مكالمة الطرف الخارجي يظل خاضعًا للمضيف وسياسات المزود.

الرابط اليدوي يقبل صيغ المشاركة فقط. روابط المضيف ورموز بدء Zoom ليست جزءًا من النموذج. لا توجد عملية تلقائية لإنشاء المكالمات ضمن هذا التغيير.

## Google Cloud

1. استخدم مشروعًا وحساب Google Workspace مخوّلين، وفعّل Google Meet REST API. فعّل Calendar API فقط عند اعتماد الربط بالتقويم.
2. جهّز شاشة موافقة OAuth وأنشئ OAuth client من نوع Web application. حدّد حساب المضيف المناسب وخطة صلاحيات المدرسين، وأضف callback HTTPS مطابقًا للمسار الفعلي عندما يصبح متاحًا.
3. اضبط GOOGLE_CLIENT_ID وGOOGLE_CLIENT_SECRET وGOOGLE_REDIRECT_URI كمتغيرات خادم في بيئة التطوير أو Hostinger. ابدأ بنطاق meetings.space.created لإنشاء وإدارة المساحات التي ينشئها التطبيق.
4. صفحة التكاملات تعرض وجود الإعداد فقط. تفويض OAuth ومعالجة callback وتخزين الرموز وتجديدها وإنشاء اللقاء ومزامنة التقويم لا تزال معلقة، ولا يوجد اتصال Google تم التحقق منه.

## Zoom Marketplace

1. من حساب Zoom مؤسسي مخوّل، أنشئ تطبيق Server-to-Server OAuth في Zoom App Marketplace. فعّل له إذن قراءة حساب المستخدم المطلوب للتحقق عبر users/me.
2. اضبط ZOOM_ACCOUNT_ID وZOOM_CLIENT_ID وZOOM_CLIENT_SECRET على الخادم. استخدم حقول البيئة الخاصة في Hostinger. لا تستخدم NEXT_PUBLIC للأسرار.
3. ادخل بصفة المالك إلى /admin/integrations واضغط «اختبار اتصال Zoom». يطلب الخادم access token مؤقتًا ويقرأ هوية الحساب، ويعرض وقت نجاح التحقق دون عرض token أو بيانات حساسة.
4. لم يتم تشغيل الاختبار بمفاتيح مزود حقيقية في هذه الجولة. إنشاء الاجتماعات وتحديثها وإلغاؤها واختيار المضيف وتفويض مستخدم Zoom الفردي ما زالت معلقة.

- [توثيق Google Meet OAuth](https://developers.google.com/workspace/meet/api/guides/authenticate-authorize)
- [إنشاء مؤتمر في Google Calendar](https://developers.google.com/workspace/calendar/api/guides/create-events)
- [توثيق Zoom Server-to-Server OAuth](https://developers.zoom.us/docs/internal-apps/s2s-oauth/)

# لوحة الطالب V2.0

## 0. سلطة الوثيقة وكيفية استخدامها

- **[A] معتمد:** اختيار صريح من محمود في جلسات تصميم لوحة الطالب أو قرار سابق سارٍ. لا يعاد فتحه تلقائيًا.
- **[D] مشتق:** عقد وظيفي أو تقني مقترح لتنفيذ قرار معتمد بأمان واتساق. يراجع مقابل المستودع ولا يتحول إلى سياسة تجارية جديدة.
- **[C] إعداد إداري:** السياسة تسمح بالتخصيص، لكن القيمة الفعلية أو قائمة الخيارات أو المزود لم تُحدد. لا تثبّت أمثلة العرض في الإنتاج.
- **[P] غير محسوم:** قرار إضافي مؤثر لم يبت فيه صاحب المشروع. لا يوقف العمل المستقل عنه، ولا يخترع Codex قيمة أو أثرًا ماليًا لسد الفجوة.

**ترتيب الأولوية:** قرارات الطالب الواردة هنا هي الأحدث في نطاق الطالب والعمليات المشتركة المتأثرة صراحةً؛ ثم Teacher V2.1 (OD-01–OD-10)، ثم Teacher V2.0 (TD)، ثم Master V1.0 (BR-001–BR-165). لا تلغي هذه الوثيقة باقي أحكام المعلم أو الإدارة أو الأمن. إذا أثر حكم جديد على محرك مشترك، ينفذ مرة واحدة وتحدث واجهات الأدوار المعنية. لا يعاد ترقيم BR أو TD أو OD. معرفات SD وSA أدناه إضافية.

### مراجع التصميم

1. LiveSchool_Master_Business_Logic_and_Architecture_Specification.md، 17 ديسمبر 2026: BR-001–BR-165، الأقسام 2–15.
2. LiveSchool_Teacher_Dashboard_Specification_V2.0.md، 18 ديسمبر 2026: قواعد TD، مصفوفة الأدوار والقبول.
3. LiveSchool_Teacher_Dashboard_Specification_V2.1.md، 18 ديسمبر 2026: OD-01–OD-10 وسجل التغييرات.
4. جلسات اعتماد الشاشات الـ12 للطالب، حتى 20 ديسمبر 2026: النصوص المحددة في سجل القرارات أدناه. هذه هي المرجعية الأعلى عند التعارض داخل النطاق.

## 14. مصفوفة الأدوار والصلاحيات والعلاقات

هذه المصفوفة عقد نطاق مستهدف [D] مشتق من القرارات؛ ليست منحًا مباشرًا لصلاحيات في الإنتاج. كل عمود يخضع للحساب الفعال والتفويض المحدد للمورد والزمن. «Admin» يعني الإدارة المخولة بالإجراء؛ لا تجعل كل موظف Admin لإتمام سير العمل. Manager لا يملك صلاحيات Admin افتراضيًا. المالية والرقابة والأكاديمية اختصاصات داخل الأدوار القائمة.

| المورد أو الإجراء | Student | Parent | Teacher | Admin | Manager | Customer Service | Support |
|---|---|---|---|---|---|---|---|
| الملف التعليمي | ذاته/طلب تعديل | مرتبط ومصرح | أسماء تعليمية لمكلف بهم | مراجعة واعتماد | مفوض فقط | القدر اللازم للخدمة | القدر اللازم للدعم |
| الكتالوج والمتاح | الأهلية والحجز | للابن المصرح | تأليف داخل تخصصه | اعتماد وتسعير | مفوض | عرض المتاح | معلومات لازمة |
| المقرر الخاص | حق الاشتراك | بيانات متابعة الابن المصرح بها | تأليف/تدريس بتكليف | مختص | مفوض | لا محتوى خاص افتراضيًا | لا محتوى خاص افتراضيًا |
| حجز ومقاعد | اختيار موعد/طلب ودفع | للابن المخول | تكليفاته فقط | اعتماد/تخصيص/إعداد | تفويض تشغيلي | متابعة ومساعدة | تشخيص تقني فقط |
| عضوية المجموعة | ذاتية وطلب نقل | الابن | مجموعته | إسناد/اعتماد/نقل | مفوض | متابعة دون منح حق | لا تعديل |
| التقوية | طلب/حجز مؤهل | الابن | يقترح ويدرس المصرح | يعتمد ويسعر | مفوض | متابعة محدودة | دعم فني |
| الحصص | دعوة مشارك مؤهل | جدول الابن المصرح، لا حق انضمام تلقائي | تكليف/انضمام مضيف | قرار جدول/بديل | تفويض | مساعدة | معالجة عطل دون فتح المضيف |
| الحضور | ذاته/عذر/اعتراض | الابن/طلب مؤهل | يسجل ويصحح في تكليفه | اعتماد الأعذار وحضور المعلم | مفوض | حالة الطلب فقط | لا كتابة |
| الاختبارات والواجبات | محاولة وتسليم ذاتي | النتائج المنشورة للابن | إنشاء/تصحيح في النطاق | مراجعة ونشر مركزي | مفوض أكاديمي | حالة عامة لازمة | تشخيص بلا أسئلة أو مفاتيح |
| الملاحظات والتقارير | نتائج مشتركة معتمدة | الابن المصرح | نطاقه/ملاحظات داخلية | اعتماد ملاحظة ونطاق مؤشرات | مفوض | لا تقارير أكاديمية افتراضيًا | لا درجات |
| الدفعات | ذاته/إثبات/طلب | الابن المصرح | لا بيانات بطاقات أو مدفوعات طالب | اعتماد مالي مخول | تفويض صريح | متابعة فقط بلا اعتماد | حالة فنية فقط |
| مستحقات المدرس | ممنوع | ممنوع | كشف معلمه فقط | مخول مالي | مفوض | ممنوع | ممنوع |
| المحادثات | مشارك مؤهل | مباشرة مع مدرس في سياق الطفل أو طلب مراجعة | مشارك مخول/تقييد أو تثبيت مجموعته | رقابة خاصة بسبب | رقابة بتفويض | غرفة/تذكرة مسندة فقط | غرفة/تذكرة مسندة فقط |
| التذاكر | طلباته | طلبات الابن المسموحة | المسندة التعليمية أو طلبه | توزيع وقرار في نطاق | مفوض | المسندة | المسندة |
| الشكاوى السرية | شكواه والإفادة المتاحة | لا اطلاع تلقائي | لا اطلاع على شكوى ضده | رقابة خاصة فقط | رقابة خاصة فقط | لا وصول تلقائي | لا وصول تلقائي |
| إدارة الحساب | ذاتي آمن/طلبات | ربط أو طلب مخول | ذاته | اعتماد/إدارة آمنة | مفوض بلا تصعيد | تحقق/دعم دون تجاوز | استرداد عبر المسار الآمن |
| الصلاحيات والتسعير والسياسات | لا | لا | لا | المخول | المفوض تحديدًا | لا | لا |

**حدود واجبة:** منح حق قراءة تقرير أو معالجة تذكرة لا يمنح سلطة تغيير مصدرها؛ مجريات الموافقات لا تنقل امتياز الموافِق للمقدم؛ صلاحية رفع ملف ليست حق قراءة ملفات آخرين؛ الطلبات العامة لا تمنح حق المورد؛ معرفة UUID ليست تفويضًا.

## 15. نموذج البيانات المنطقي والعلاقات

الأسماء في هذا القسم وصف للكيانات المطلوبة وليست أوامر CREATE TABLE. راجع العلاقات الفعلية وRPC والسياسات قبل أي ترحيل، واستخدم الموجود أو وسّعه بدل نسخ الكيان.

| المجال | الكيانات والعلاقة المرجعية | الثوابت |
|---|---|---|
| الهوية | auth identity 1:1 profile، profile 1:N role assignments، profile 1:N profile change requests | الدور موثوق من الخادم، تغييرات الطالب مراجعة، UID ثابت |
| الأسرة | الطالب N:M الولي عبر guardian links مؤرخة + طلبات ربط | رابط متحقق وفعال قبل القراءة، نطاق ابن محدد |
| التعليم | academic stage → grade → tracks → terms → subjects؛ تاريخ مسار/صف الطالب؛ teacher approved specialties | المرحلة والصف والمادة والتكليف متوافقة |
| المحتوى | course 1:N versions، version 1:N units/lessons، lesson logical ID/version mapping؛ progress (student, lesson/version) | إصدار منشور واحد صالح للسياق، خاص، تاريخ تقدم محفوظ |
| المجموعة | learning group → course/grade/track/term/assigned teacher؛ student N:M groups عبر memberships مؤرخة | سعة + holds، تخصيص ذري، غير مؤهل ممنوع |
| التقوية | remedial class → تخصص/مدرس، memberships، session entitlements، recommendation، pre/post results | خدمة مستقلة، كل حصة حق محدد |
| الحجز | booking/order 1:N order items؛ price quote/version، seat hold، waitlist، allocation request | انتهاء عرض وحجز مستقلان، كل بند مستقل |
| المال | order 1:N payments، payment allocations ↔ items/installments، refunds ↔ allocations، payment plan snapshot 1:N installments | مراجع فريدة، مبالغ مؤكدة، مجموع تخصيصات محفوظ، استرداد لا يتجاوز الصافي |
| الحصص | session → group XOR remedial class؛ meeting provider records، roster snapshots، execution/coverage requests، authorized recording | حصة تعليمية واحدة رغم تغيير المزود، أهلية زمنية |
| الحضور | session+student → attendance decision، raw participation intervals، revision history، excuse/objection | قرار رسمي واحد وتاريخ تصحيح، اتحاد الفترات |
| التقييم | assessment/version → questions/rubric؛ scope، attempts/submissions، saved answers، grade/release decisions، question bank، remedial skill mapping | نسخة ثابتة ومؤقت خادم، نشر ومعالجة ضمن النطاق |
| التقارير | metric definitions/policy versions، report runs، published results، approved shared notes، recommendations | لا جدول نتائج موازٍ؛ صلاحية عند الاستعلام والتصدير |
| التواصل | context thread → membership intervals → messages → private attachments، read receipts، pins، mute، moderation actions | سياق فردي فريد، صلاحية تاريخية، حجب ومراجعة |
| الدعم | ticket ↔ reference إلى مورد، department/assignment history، replies، SLA policy/pauses/escalations، complaints، knowledge articles | لا نسخ لطلب الموافقة، لا صلاحية من التذكرة |
| الموافقات | typed approval request → subject resource، review/audit، domain execution result | إعادة محاولة آمنة، التنفيذ منفصل عن الاعتماد |
| الحساب والأحداث | account preferences، security events، notifications، audit log؛ closure request/retention | حدث موثوق، منع التكرار، حماية الأدلة |

### 15.1 قواعد الربط والتنفيذ [D]

- خادم Next.js واجهات ومسارات/Server Actions، طبقة خدمات مجال مشتركة، Supabase Auth/PG/RLS/Storage/Realtime. المهام المؤجلة (انتهاء الحجز المؤقت، التذكير، SLA، الأقساط، auto-submit، التصعيد) تستخدم بنية الجدولة القائمة أو آلية معتمدة؛ كل وظيفة آمنة أمام إعادة المحاولة والتزامن. لا تعتمد على فتح المتصفح أو تغيير الساعة من العميل.
- قواعد السعة والتخصيص والتحصيل والاسترداد والإقفال والموافقة والبدء النهائي للمحاولة تنفذ داخل transactions ذرية مع قيود فريدة/قفل مناسب؛ تسجل نتيجة التنفيذ. لا تفرض قيودًا عامة على بيانات تاريخية قبل المصالحة. لا صلاحية service_role من الواجهة ولا RPC SECURITY DEFINER واسعة غير مقيدة.
- قراءات العرض والتصدير والروابط الخاصة وRealtime تخضع لحكم الأهلية نفسه. signed URL ليست بديلًا عن الترخيص، صلاحية قصيرة أو proxy عند الحاجة؛ ضبط التخزين المؤقت/التحديث عند النقل أو تعليق الحساب.
- عند تغيير نطاق مشترك (اختيار المدرس، فقط مواعيد الطالب؛ سياق الدردشة؛ اعتماد الملاحظات؛ الأقساط والحقوق) يلزم مسار الإدارة المخولة لإعداد السياسة ومراجعتها، ومسار المدرس/الولي للتعامل مع الأثر المقيد. لا نجاح واجهة طالب إذا كان الإجراء الإداري المطلوب غير موجود.

## 16. حالات العمليات والبوابات

هذه أسماء منطقية [D] تُطابق enums/states الفعلية؛ لا تفرض إعادة تسمية مخطط البيانات اعتباطًا. حالات الدفع، العضوية، الطلب، الموافقة والتفاعل مستقلة.

| العملية | الانتقالات الجوهرية | شرط/ممنوع |
|---|---|---|
| الحساب | pending verification → active → suspended/restricted أو closed بعد الطلب | لا ترقية دور من signup، لا دخول بJWT قديم بعد سحب الحق |
| تعديل بيانات | draft/submitted → reviewing → approved/rejected/withdrawn → executed/failed عند الاعتماد | الاعتماد لا يساوي نجاح التنفيذ؛ كل حقول بيانات الطالب مراجعة |
| ربط ولي | requested → verifying → approved/active أو rejected → ended/revoked | صحة العلاقة، صلاحية لكل ابن، حفظ التاريخ |
| عرض السعر | issued/valid → accepted/expired/replaced | بعد الانتهاء إعادة عرض وتأكيد قبل الدفع |
| المقعد | waiting availability → held → allocated/released/expired | مهلة وسعة وقفل؛ عدم تحصيل قبل توفر الخدمة |
| الطلب والدفع | draft → payable → payment pending/confirmed/rejected/reconciliation | منع دفع مكرر، لا إثبات معلق يفتح خدمة |
| الموافقة والتخصيص | pending → approved/rejected → allocating/allocated/exception | أهلية/جدول/سعة/مبلغ كافٍ؛ لا تفعيل بلا تخصيص صالح |
| الاشتراك والقسط | pending → active (حقوق الخطة) → restricted/overdue → restored/ended | تاريخ وإجراءات دخول موثقة، لا حذف أو إعادة تخصيص بسبب دفعة مكررة |
| نقل المجموعة | requested → reviewed → approved → executed/rejected/withdrawn | ذرية واستمرار الحق المكافئ وعدم تكرار رسوم، معالجة السعة |
| التقوية | draft proposal → approved/active → operational closed؛ academic pending → evaluated/closed | مستقلان؛ حجز الحصة حق منفصل |
| الحصة | scheduled → available/in progress → awaiting confirmation → executed أو rescheduled/cancelled | تنفيذ موثق؛ بدل/تعويض تحت اعتماد |
| الحضور | unresolved → reviewed confirmed → corrected | سجل تاريخ رسمي، عذر إداري مستقل، عدم الغياب تلقائيًا |
| التقييم | draft → approved/published schedule → open → closed → grading → released batches | واجب مباشر ضمن النطاق؛ الامتحان مراجعة قبل العرض ونشر بعد النهاية |
| المحاولة | eligible → in progress → submitted/auto submitted → graded → released | تثبيت النسخة/الوقت، لا تحرير بعد التسليم |
| التوصية | proposed → reviewed/approved → shown → saved/declined/booking initiated | ليست عملية دفع، لا خلق اشتراك آلي |
| الملاحظة المشتركة | internal/proposed → submitted → approved shared/rejected | أي نسخة نصية جديدة تحتاج مراجعة قبل الظهور |
| الرسالة | pending send → allowed/delivered أو pending review → allowed/rejected/hidden | لا تعديل/حذف مستخدم ولا تسريب محتوى محجوب |
| المحادثة | active → send restricted أو ended/archived | قراءة تاريخ مؤهل فقط، حالة الحساب شرط |
| التذكرة | open → assigned → handling/waiting necessary user → solution → closed/reopened/withdrawn | SLA داخلي منفصل ورفض auto-close للشكوى الحساسة |
| الاسترداد | requested → review → approved/rejected → executed/confirmed/reconciliation | اعتماد لا يساوي حوالة؛ لا يتجاوز صافي البند |
| الإغلاق السنوي/الحساب | requested أو batch prepared → reviewed → executed/reconciled | أثر محصور، تاريخ وأدلة والتزامات محفوظة |

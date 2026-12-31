# رحلات العمل

قياسات آلية مع حسابات أدوار وبيانات اصطناعية. لا ملاحظات بشرية أو قياسات رضا. في كل صف تم فتح القائمة، ضغط Escape، إعادة الفتح واختيار رابط داخلي. الرحلة المباشرة من الرأس نقرتان، والاختبار يتضمن تفاعلين إضافيين للتحقق من الإغلاق.

| الدور | الوجهة | استعادة التركيز | القائمة المفتوحة بعد التنقل | فتح قبل/بعد ms | انتقال قبل/بعد ms |
| --- | --- | --- | --- | --- | --- |
| الإدارة | /admin/people | true | 0 | 48 / 75 | 1011 / 1049 |
| خدمة العملاء | /customer-service/requests | true | 0 | 67 / 60 | 352 / 336 |
| المدير | /manager/requests | true | 0 | 69 / 52 | 338 / 306 |
| ولي الأمر | /parent/children | true | 0 | 84 / 73 | 347 / 342 |
| الطالب | /student/courses | true | 0 | 45 / 87 | 319 / 268 |
| الدعم | /support/requests | true | 0 | 58 / 77 | 353 / 324 |
| المدرس | /teacher/courses | true | 0 | 41 / 73 | 284 / 255 |

## رحلة الطلب

كتب الموظف الرد، بحث عن عبارة لا تطابق الطلب ثم أزال البحث وعاد إلى البطاقة. بعد ذلك أرسل ردًا بنقرة مزدوجة مع قطع الاستجابة لمدة 500ms ثم إلغاء الطلب. عُدّت طلبات HTTP فعليًا قبل الإلغاء. لم يُرسل رد إلى مستخدم حقيقي.

| الدور | المسودة قبل/بعد | POST قبل/بعد | تنبيه بعد الانقطاع | مسح موحد | زمن البحث قبل/بعد ms |
| --- | --- | --- | --- | --- | --- |
| خدمة العملاء | 0 / 1 | 2 / 1 | انقطع الاتصال ولم نتمكن من تأكيد الحفظ. راجع سجل النشاط قبل إعادة المحاولة. | 1 | 14 / 17 |
| المدير | قراءة | — | — | 1 | 19 / 26 |
| الدعم | 0 / 1 | 2 / 1 | انقطع الاتصال ولم نتمكن من تأكيد الحفظ. راجع سجل النشاط قبل إعادة المحاولة. | 1 | 13 / 16 |

## رحلات مترابطة

غطت الجولة المرجعية تسع حالات Playwright في portal-fixtures.ts. شملت 12 مساحة لولي الأمر وتبديل الطالب وإلغاء الربط، ملخص الإدارة وطابور المراجعات، الأهلية وحجز بدائل لمادتين، بقاء سياق مجموعة المدرس، حفظ مسودة واجب الطالب وإعادة فتحها، ووصول المدير والدعم وخدمة العملاء إلى الطابور المخصص لكل منهم. اختُبرت واجهة التصحيح بملفات اصطناعية في admin-people-browser.mjs مع TARGET_REVIEW=1. توضح وثيقة القبول ما أُعيد بعد التعديل. لا تعني هذه الاختبارات إتمام معاملة حقيقية في كل مسار.

## سجل حالات Chromium

الأسماء الأصلية للاختبارات لتسهيل مطابقة السجل مع portal-fixtures.ts. تشير الشرطة إلى عدم احتساب إعادة مستقلة. تُعرض نتائج التشغيل الواسع منفصلة عن الإعادات الانتقائية.

| الاختبار | الجولة الأولى | إعادة |
| --- | --- | --- |
| parent evidence across twelve workspaces | نجح | نجح |
| subject catalog filters grades and systems without publishing an extra course | نجح | — |
| subject catalog admin filters and edits associations | تعثر | نجح |
| Google entry renders the loaded identity widget without the fallback | نجح | — |
| Google entry login | نجح | — |
| Google entry register | نجح | — |
| Google entry teacher | نجح | — |
| Google entry login-en | نجح | — |
| Public policies open before Google registration | نجح | — |
| Google PKCE cancellation, missing state and external destination rejection | نجح | — |
| Google local HTTP fixture exchanges a PKCE code, keeps teacher intent, persists only Supabase session and logs out | تعثر | نجح |
| guest applicant signup renders without CAPTCHA at 375px | نجح | — |
| guest applicant signup renders without CAPTCHA at 768px | نجح | — |
| guest applicant signup renders without CAPTCHA at 1440px | نجح | — |
| confirmed roleless applicants reach the application even when profile RLS hides the row | نجح | — |
| retired teacher tracking URL never renders a public lookup form | نجح | — |
| isolated portal boundary for admin including suspension | نجح | — |
| isolated portal boundary for manager including suspension | نجح | — |
| isolated portal boundary for teacher including suspension | نجح | — |
| isolated portal boundary for student including suspension | نجح | — |
| isolated portal boundary for parent including suspension | نجح | — |
| isolated portal boundary for customer_service including suspension | نجح | — |
| isolated portal boundary for support including suspension | نجح | — |
| global internal tabs for admin | نجح | — |
| global internal tabs for manager | نجح | — |
| global internal tabs for teacher | تعثر | نجح |
| global internal tabs for student | نجح | — |
| global internal tabs for parent | نجح | — |
| global internal tabs for customer_service | نجح | — |
| global internal tabs for support | نجح | — |
| dashboard tabs keep RTL selection visible across history and resizing | نجح | — |
| guest attendance deep links preserve valid session IDs only | نجح | — |
| contact page presents readable Arabic channel instructions | نجح | — |
| public navigation preserves stage context and guests must sign in for the student portal | نجح | — |
| the landing page keeps its scroll scenes and Home 2 keeps the original catalog | نجح | — |
| every grade provides Arabic and Languages tracks | نجح | — |
| trial exercises cover every grade and subject without enrollment | نجح | — |
| each school stage card opens its academic years | نجح | — |
| the stages page links its languages card to the filtered catalog | نجح | — |
| exam navigation and scoped reads for admin | نجح | — |
| exam navigation and scoped reads for manager | نجح | — |
| exam navigation and scoped reads for teacher | نجح | — |
| exam navigation and scoped reads for parent | نجح | — |
| exam navigation and scoped reads for student | نجح | — |
| exam navigation and scoped reads for customer_service | نجح | — |
| exam navigation and scoped reads for support | نجح | — |
| service pages deny a student before reading the queue, then allow assigned service work | نجح | — |
| subject teacher cards scroll horizontally within the mobile row | نجح | — |
| public header spans the viewport and stays at the top while scrolling | نجح | — |
| teachers directory combines stage, year and subject and resets pagination | تعثر | نجح |
| the teachers directory filters by subject and shows square portraits above names | تعثر | نجح |
| staff dashboards and team form are responsive and accessible at 375px | تعثر | نجح |
| staff dashboards and team form are responsive and accessible at 768px | تعثر | نجح |
| staff dashboards and team form are responsive and accessible at 1440px | تعثر | نجح |
| weekly calendar renders its lessons without document overflow at 375px | نجح | نجح |
| weekly calendar renders its lessons without document overflow at 768px | نجح | نجح |
| weekly calendar renders its lessons without document overflow at 1440px | نجح | نجح |
| calendar lesson details, week controls, date picker, course filters and empty states work | نجح | نجح |
| admin creates staff via server action and rejects duplicate or retired roles | نجح | — |
| a student cannot open an unrelated group by its direct link | نجح | — |
| teacher rejects whitespace-only names without changing saved profile | نجح | — |
| parent bookmarks select only linked learners and stop showing data after unlink | نجح | — |
| PA-08-02 parent indicator follows approved weights and hides incomplete totals | نجح | — |
| PA-01-01 PA-01-03 PA-01-04 family transitions and authorized priorities | نجح | — |
| PA-01-02 PA-01-05 sibling shortcuts recheck permissions in an existing session | تعثر | نجح |
| PA-04-01 parent records a shared choice and loses write access with booking permission | نجح | — |
| PA-03-01 PA-03-02 PA-03-03 PA-03-05 current and historical plans keep child context | نجح | — |
| PA-11-04 parent submits a confidential complaint on their selected ticket | نجح | — |
| PA-10-01 parent chooses the correct sibling for the same teacher and course | نجح | — |
| tagged parent is rejected before dashboard data loads | نجح | — |
| PA-08-04 PA-08-05 corrected archive filters both exports and rechecks a revoked link | نجح | — |
| parent financial access alone hides academic feedback | نجح | — |
| parent assignment feedback stays scoped to the selected active learner | نجح | — |
| parent attendance retains the chosen learner and rejects stale or duplicate selections | نجح | — |
| parent schedule retains the chosen learner and rejects stale or duplicate selections | نجح | — |
| the student account link switches from the public header to portal navigation | نجح | — |
| finance navigation and scoped data for admin | نجح | — |
| finance navigation and scoped data for manager | نجح | — |
| finance navigation and scoped data for teacher | نجح | — |
| finance navigation and scoped data for parent | نجح | — |
| finance navigation and scoped data for student | نجح | — |
| finance navigation and scoped data for customer_service | نجح | — |
| finance navigation and scoped data for support | نجح | — |
| a parent must choose the beneficiary before submitting an order | نجح | — |
| student payments never submit a stale receipt and reuse the same request on retry | نجح | — |
| private bank preserves answers on interruption, verifies save and reopens on mobile | نجح | — |
| teacher assessment editor restricts the author context on mobile | نجح | — |
| teacher AAL rejection routes a direct dashboard visit to challenge | نجح | — |
| teacher remedial report shows unavailable when neither exam is released | نجح | — |
| all twelve teacher screens fit four widths and allow keyboard access | نجح | — |
| scoped support destination for student | نجح | — |
| scoped support destination for teacher | نجح | — |
| header notification interactions for student | نجح | — |
| header notification interactions for parent | نجح | — |
| header notification interactions for admin | نجح | — |
| header notification interactions for teacher | نجح | — |
| header notification interactions for manager | نجح | — |
| header notification interactions for support | نجح | — |
| header notification interactions for customer_service | نجح | — |
| teacher bell opens scoped destinations and dismisses outside the menu | نجح | — |
| teacher RTL dashboard V2 across four widths with accessible navigation | نجح | — |
| public course keeps the enrollment path for guest | نجح | — |
| public course keeps the enrollment path for student | نجح | — |
| public course keeps the enrollment path for parent | نجح | — |
| teacher requests parent access, switches dashboards and can select only a linked child | تعثر | نجح |
| public course keeps signed-in teachers out of guest signup and learner enrollment | نجح | — |
| teacher submits a complete edition without setting a price or teacher id | نجح | — |
| teacher legacy links keep shared resources separate from the reset portal | نجح | — |
| admin overview uses scoped totals, Cairo days, RTL tabs and the review queue | نجح | — |
| parent sections use separate pages and sidebar navigation at 375px | نجح | — |
| parent sections use separate pages and sidebar navigation at 768px | نجح | — |
| parent sections use separate pages and sidebar navigation at 1024px | نجح | — |
| parent sections use separate pages and sidebar navigation at 1440px | نجح | — |
| parent sections use separate pages and sidebar navigation at 1920px | نجح | — |
| parent submits the next installment only and cannot set the payer | نجح | — |
| parent full term uses a server quote key without client prices | نجح | — |
| guardian reviews their credit before checking out an upgrade | نجح | — |
| parent combines a session and a separate group across children | نجح | — |
| parent quotes two children and confirms the exact quote | نجح | — |
| parent submits a released question without answer keys | نجح | — |
| parent submits a scoped correction for one learner | نجح | — |
| guardian submits evidence for the specific request only and confirms account closure explicitly | نجح | — |
| parent children and support use live workspaces | نجح | — |
| parent navigation keeps explicit child context on scoped pages only | نجح | نجح |
| catalog remains responsive without teacher draft assignment | تعثر | نجح |
| service queue scope and next action for support | نجح | — |
| service queue scope and next action for customer_service | نجح | — |
| service queue scope and next action for manager | نجح | — |
| admin group, profile and service projections render without error boundaries | نجح | — |
| administration grants and revokes only the selected course report scope | نجح | — |
| manual financial handoff requires two confirmations and clears the statement after delivery | نجح | — |
| admin reconciles a financial period and cannot confirm stale form dates | نجح | — |
| teacher group context stays selected across activities on mobile | نجح | — |
| teacher V2 keeps the account link and redirects retired aliases | نجح | — |
| teacher accessibility audit for every dashboard destination | نجح | — |
| admin retains teacher accounts and reviews applications inside user management | تعثر | نجح |
| term booking retains the selected subject across quotation and acceptance | نجح | — |
| administrative message review requires recorded access before a decision | نجح | — |
| a student sees refund decisions and requests only an amount within the available balance | نجح | — |
| teacher drawer, group pagination, search and calendar preserve navigation | نجح | — |
| teacher pages use RTL side navigation at 375px | نجح | — |
| teacher pages use RTL side navigation at 768px | نجح | — |
| teacher pages use RTL side navigation at 1440px | نجح | — |
| student payments separate installments within each individual subject | نجح | — |
| student payments show the next installment without a duplicate full payment | نجح | — |
| student submits one receipt or cancellation for both subjects | نجح | — |
| dashboard routes, RTL, and responsive layout at 375px | نجح | — |
| dashboard routes, RTL, and responsive layout at 768px | نجح | — |
| dashboard routes, RTL, and responsive layout at 1440px | نجح | — |
| student shell and twelve destinations at 375px | نجح | — |
| student shell and twelve destinations at 768px | نجح | — |
| student shell and twelve destinations at 1024px | نجح | — |
| student shell and twelve destinations at 1440px | نجح | — |
| student shell and twelve destinations at 1920px | نجح | — |
| admin must explicitly verify the combined receipt amount | تعثر | نجح |
| admin checks eligibility once and submits separate alternative slots for two subjects | نجح | — |
| SA-03 six student courses, scoped homework and session survive reload | نجح | — |
| student homework autosaves and reopens without submitting | نجح | نجح |
| student selects prepaid remedial sessions and continues to the payment workspace | نجح | — |

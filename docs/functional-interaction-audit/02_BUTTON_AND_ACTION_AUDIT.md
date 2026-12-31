# اختبارات الأزرار والإجراءات

أُضيفت معرّفات موقع المصدر في بناء محلي مؤقت. سجل مستمع المتصفح 1225 حدثًا، بما فيها التكرارات والأحداث العامة خارج اللوحات. حُذفت أدوات الوسم من بناء الإصدار. يربط evidence.actions العنصر باسم الاختبار، ولا يكفي نجاح الاختبار لإثبات كل نقرة فيه.

| المجموعة | العدد | اختُبرت | نجاح معزول | جزئي | لم تختبر | خارجي | لا ينطبق |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AdminPageSize | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| Button | 134 | 13 | 4 | 9 | 121 | 0 | 0 |
| CourseCoverLink | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| DialogClose | 7 | 0 | 0 | 0 | 7 | 0 | 0 |
| DialogTrigger | 23 | 1 | 1 | 0 | 22 | 0 | 0 |
| EmptyState | 6 | 0 | 0 | 0 | 4 | 0 | 2 |
| ImageField | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| Indicator | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| IntroVideoField | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| Link | 200 | 84 | 42 | 42 | 113 | 0 | 3 |
| ParentChildPicker | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| StudyPage | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| Tabs | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| TabsTrigger | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| a | 29 | 4 | 2 | 2 | 24 | 1 | 0 |
| audio | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| button | 290 | 74 | 7 | 67 | 216 | 0 | 0 |
| details | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| dialog | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| form | 168 | 57 | 0 | 57 | 111 | 0 | 0 |
| input | 335 | 113 | 4 | 109 | 222 | 0 | 0 |
| select | 151 | 42 | 0 | 42 | 109 | 0 | 0 |
| summary | 75 | 37 | 28 | 9 | 38 | 0 | 0 |
| textarea | 77 | 24 | 0 | 24 | 53 | 0 | 0 |
| video | 5 | 0 | 0 | 0 | 5 | 0 | 0 |

تحقق فتح وإغلاق 358 حالة details. فُحص محتوى ست نوافذ وإغلاقها بلوحة المفاتيح في جولة مركزة. هذه قياسات حالات متكررة. راجع المصفوفة للتفاصيل. صُنفت أزرار الإرسال الضمني وpopoverTarget وفق آليتها الأصلية. أبقينا شروط التعطيل والصلاحيات.

## سجل اختبارات Chromium الناجحة في الجولة الأولى

- parent evidence across twelve workspaces
- subject catalog filters grades and systems without publishing an extra course
- subject catalog admin filters and edits associations
- Google entry renders the loaded identity widget without the fallback
- Google entry login
- Google entry register
- Google entry teacher
- Google entry login-en
- Public policies open before Google registration
- Google PKCE cancellation, missing state and external destination rejection
- Google local HTTP fixture exchanges a PKCE code, keeps teacher intent, persists only Supabase session and logs out
- guest applicant signup renders without CAPTCHA at 375px
- guest applicant signup renders without CAPTCHA at 768px
- guest applicant signup renders without CAPTCHA at 1440px
- confirmed roleless applicants reach the application even when profile RLS hides the row
- retired teacher tracking URL never renders a public lookup form
- isolated portal boundary for admin including suspension
- isolated portal boundary for manager including suspension
- isolated portal boundary for teacher including suspension
- isolated portal boundary for student including suspension
- isolated portal boundary for parent including suspension
- isolated portal boundary for customer_service including suspension
- isolated portal boundary for support including suspension
- global internal tabs for admin
- global internal tabs for manager
- global internal tabs for teacher
- global internal tabs for student
- global internal tabs for parent
- global internal tabs for customer_service
- global internal tabs for support
- dashboard tabs keep RTL selection visible across history and resizing
- guest attendance deep links preserve valid session IDs only
- contact page presents readable Arabic channel instructions
- public navigation preserves stage context and guests must sign in for the student portal
- the landing page keeps its scroll scenes and Home 2 keeps the original catalog
- every grade provides Arabic and Languages tracks
- trial exercises cover every grade and subject without enrollment
- each school stage card opens its academic years
- the stages page links its languages card to the filtered catalog
- exam navigation and scoped reads for admin
- exam navigation and scoped reads for manager
- exam navigation and scoped reads for teacher
- exam navigation and scoped reads for parent
- exam navigation and scoped reads for student
- exam navigation and scoped reads for customer_service
- exam navigation and scoped reads for support
- service pages deny a student before reading the queue, then allow assigned service work
- subject teacher cards scroll horizontally within the mobile row
- public header spans the viewport and stays at the top while scrolling
- teachers directory combines stage, year and subject and resets pagination
- the teachers directory filters by subject and shows square portraits above names
- staff dashboards and team form are responsive and accessible at 375px
- staff dashboards and team form are responsive and accessible at 768px
- staff dashboards and team form are responsive and accessible at 1440px
- weekly calendar renders its lessons without document overflow at 375px
- weekly calendar renders its lessons without document overflow at 1440px
- calendar lesson details, week controls, date picker, course filters and empty states work
- admin creates staff via server action and rejects duplicate or retired roles
- a student cannot open an unrelated group by its direct link
- teacher rejects whitespace-only names without changing saved profile
- parent bookmarks select only linked learners and stop showing data after unlink
- PA-08-02 parent indicator follows approved weights and hides incomplete totals
- PA-01-01 PA-01-03 PA-01-04 family transitions and authorized priorities
- PA-01-02 PA-01-05 sibling shortcuts recheck permissions in an existing session
- PA-04-01 parent records a shared choice and loses write access with booking permission
- PA-03-01 PA-03-02 PA-03-03 PA-03-05 current and historical plans keep child context
- PA-11-04 parent submits a confidential complaint on their selected ticket
- PA-10-01 parent chooses the correct sibling for the same teacher and course
- tagged parent is rejected before dashboard data loads
- PA-08-04 PA-08-05 corrected archive filters both exports and rechecks a revoked link
- parent financial access alone hides academic feedback
- parent assignment feedback stays scoped to the selected active learner
- parent attendance retains the chosen learner and rejects stale or duplicate selections
- parent schedule retains the chosen learner and rejects stale or duplicate selections
- the student account link switches from the public header to portal navigation
- finance navigation and scoped data for admin
- finance navigation and scoped data for manager
- finance navigation and scoped data for teacher
- finance navigation and scoped data for parent
- finance navigation and scoped data for student
- finance navigation and scoped data for customer_service
- finance navigation and scoped data for support
- a parent must choose the beneficiary before submitting an order
- student payments never submit a stale receipt and reuse the same request on retry
- private bank preserves answers on interruption, verifies save and reopens on mobile
- teacher assessment editor restricts the author context on mobile
- teacher AAL rejection routes a direct dashboard visit to challenge
- teacher remedial report shows unavailable when neither exam is released
- all twelve teacher screens fit four widths and allow keyboard access
- scoped support destination for student
- scoped support destination for teacher
- header notification interactions for student
- header notification interactions for parent
- header notification interactions for admin
- header notification interactions for teacher
- header notification interactions for manager
- header notification interactions for support
- header notification interactions for customer_service
- teacher bell opens scoped destinations and dismisses outside the menu
- teacher RTL dashboard V2 across four widths with accessible navigation
- public course keeps the enrollment path for guest
- public course keeps the enrollment path for student
- public course keeps the enrollment path for parent
- teacher requests parent access, switches dashboards and can select only a linked child
- public course keeps signed-in teachers out of guest signup and learner enrollment
- teacher submits a complete edition without setting a price or teacher id
- teacher legacy links keep shared resources separate from the reset portal
- admin overview uses scoped totals, Cairo days, RTL tabs and the review queue
- parent sections use separate pages and sidebar navigation at 375px
- parent sections use separate pages and sidebar navigation at 768px
- parent sections use separate pages and sidebar navigation at 1024px
- parent sections use separate pages and sidebar navigation at 1440px
- parent sections use separate pages and sidebar navigation at 1920px
- parent submits the next installment only and cannot set the payer
- parent full term uses a server quote key without client prices
- guardian reviews their credit before checking out an upgrade
- parent combines a session and a separate group across children
- parent quotes two children and confirms the exact quote
- parent submits a released question without answer keys
- parent submits a scoped correction for one learner
- guardian submits evidence for the specific request only and confirms account closure explicitly
- parent children and support use live workspaces
- parent navigation keeps explicit child context on scoped pages only
- catalog remains responsive without teacher draft assignment
- service queue scope and next action for support
- service queue scope and next action for customer_service
- service queue scope and next action for manager
- admin group, profile and service projections render without error boundaries
- administration grants and revokes only the selected course report scope
- manual financial handoff requires two confirmations and clears the statement after delivery
- admin reconciles a financial period and cannot confirm stale form dates
- teacher group context stays selected across activities on mobile
- teacher V2 keeps the account link and redirects retired aliases
- teacher accessibility audit for every dashboard destination
- admin retains teacher accounts and reviews applications inside user management
- term booking retains the selected subject across quotation and acceptance
- administrative message review requires recorded access before a decision
- a student sees refund decisions and requests only an amount within the available balance
- teacher drawer, group pagination, search and calendar preserve navigation
- teacher pages use RTL side navigation at 375px
- teacher pages use RTL side navigation at 768px
- teacher pages use RTL side navigation at 1440px
- student payments separate installments within each individual subject
- student payments show the next installment without a duplicate full payment
- student submits one receipt or cancellation for both subjects
- dashboard routes, RTL, and responsive layout at 375px
- dashboard routes, RTL, and responsive layout at 768px
- dashboard routes, RTL, and responsive layout at 1440px
- student shell and twelve destinations at 375px
- student shell and twelve destinations at 768px
- student shell and twelve destinations at 1024px
- student shell and twelve destinations at 1440px
- student shell and twelve destinations at 1920px
- admin must explicitly verify the combined receipt amount
- admin checks eligibility once and submits separate alternative slots for two subjects
- SA-03 six student courses, scoped homework and session survive reload
- student homework autosaves and reopens without submitting
- student selects prepaid remedial sessions and continues to the payment workspace

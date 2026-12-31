import { FilterForm } from "@/shared/components/ui/responsive-filters";
import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {listWindow,anyText,isReference,type ListQuery} from "@/dashboards/admin/components/admin-list-query";
import {PublishPlan,SubjectPlan,type Plan} from "./subject-plan";
import { StatementExport } from "@/shared/components/statement-export";
import { OperationHistory } from "@/features/teachers/operation-history";
import { TeacherReviews } from "@/features/teachers/teacher-reviews";

import { SettlementQueue } from "./settlement-queue";
import { TransferStatement } from "./transfer-statement";
import { RefundPanel } from "./refund-panel";
import { SiblingSettings } from "./sibling-settings";
import { TermForm } from "./term-form";
import { PeriodReconciliation } from "./period-reconciliation";
import { dashboardFor } from "@/features/auth/dashboard-roles";
import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { financialOperations } from "@/features/finance/operations";
import { FinanceOperationForm } from "@/features/finance/operation-form";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { FamilyBalances } from "./family-balances";
import { FamilyStages } from "./family-stages";
import { FamilyCart } from "./family-cart";
import { egpMinor } from "@/features/finance/money";
import { financeReportRange, financeTransactionsCsv, type FinancePosting } from "@/features/finance/export";
import { FilePayment, ReceiptDownload } from "@/features/finance/payment-form";
import { cn } from "@/shared/utils/class-names";
import Link from "next/link";

type Catalog = {
  subscriptions?: { title: string; kind: "course" | "group" | "remedial"; state: string; starts_at: string; ends_at: string }[];
  students: { id: string; name: string }[];
  offers: { kind?:string; id: string; title: string; price_minor: string; course_title: string; duration_days: number }[];
  methods: { id: string; kind: string; label: string; instructions: string }[];
};
type PaymentGroup = {order_id:string;booking:string;first_paid_item:string;total_minor:string;items:number};
type Order = { id: string; title: string; price_minor: number; discount_minor: number; payable_minor: number; payment_state: string; subscription_state: string; ends_at: string | null };
type Claim = { claim: string; order_id: string; title: string; payment_state: string; payable_minor: string; method: string; reference_code: string | null; receipt_key: string | null };
type Accounting = { course: string; group_id: string | null; recognized_minor: string; outstanding_payables_minor: string };
type Report = { course: string; group_id: string | null; collections: string; discounts: string; refunds: string; net_collections: string; teacher_liabilities: string; payouts: string; expenses: string };

const labels: Record<string, string> = {
  pending_payment: "بانتظار الدفع", pending_academic_approval: "بانتظار الموافقة الأكاديمية", active: "نشط", expired: "منتهي", suspended: "معلّق",
  cancelled: "ملغى", refunded: "مسترد", scheduled: "يبدأ لاحقًا", pending: "جديد", under_review: "قيد المراجعة", confirmed: "مؤكد", rejected: "مرفوض",
  none: "دون طلب دفع", partially_refunded: "مسترد جزئيًا", fully_refunded: "مسترد بالكامل", approved: "معتمد", settled: "تم الصرف",
};
const button = "min-h-11 rounded-lg bg-primary px-4 text-primary-foreground";
function status(key: string) { return labels[key] ?? key; }

const tabs = [
  { key: "overview", label: "نظرة عامة" },
  { key: "orders", label: "طلبات اشتراكات" },
  { key: "claims", label: "طلبات دفع" },
  { key: "reports", label: "تقارير مالية" },
  { key: "operations", label: "عمليات مباشرة" },
];

export async function FinanceWorkspace({ searchParams, embedded = false }: { searchParams?: Promise<ListQuery & { from?: string; until?: string; tab?: string; student?:string|string[] }>; embedded?: boolean }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams ?? Promise.resolve({ from: undefined, until: undefined, tab: undefined, student:undefined })]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  if (!embedded && account.roles.length===1 && account.roles[0]==="teacher") redirect("/teacher/finance");
  if (embedded && !account.roles.includes("student")) return null;
  if (!embedded && dashboardFor(account.roles) === "/student") redirect("/account#payments");
  const familyView = account.roles.includes("teacher") && account.roles.includes("parent") && account.roles.length===2;
  const roles = embedded ? ["student"] : familyView ? ["parent"] : account.roles;
  const customer = roles.some(role => role === "student" || role === "parent");
  const catalogTerms=!embedded&&roles.includes("student")?await client.rpc("term_catalog"):null;
  const staff = roles.some(role => ["admin", "manager", "customer_service"].includes(role));
  if (!customer && !staff) notFound();
  const report = roles.some(role => ["admin", "manager"].includes(role));
  const activeTab = tabs.find((t) => t.key === query.tab)?.key ?? "overview";
  const adminClaims=activeTab==="claims"&&roles.includes("admin");
  const filters:ListQuery=query as ListQuery;
  function claimPage(session:NonNullable<typeof client>){
    const {start,end,term,pattern,ascending}=listWindow(filters);
    let request=session.rpc("finance_staff_queue",{},{count:"exact"}).order("title",{ascending}).order("claim").range(start,end);
    if(term)request=request.or(anyText(["title","reference_code"],pattern)+(isReference(term)?",claim.eq."+term+",order_id.eq."+term:""));
    if(filters.state==="pending"||filters.state==="under_review")request=request.eq("payment_state",filters.state);
    return request;
  }
  const showReports = report && activeTab === "reports";
  const clock = showReports && (query.from === undefined || !query.until)
    ? await client.rpc("finance_report_clock") : null;
  const range = showReports ? financeReportRange(query.from, query.until === "" ? undefined : query.until,
    clock && !clock.error && clock.data != null ? Number(clock.data) : null) : null;
  const bounds = range ? { p_from: range.from, p_until: range.until } : null;
  const [catalogResult, ordersResult, queueResult, reportResult, txResult, accountingResult] = await Promise.all([
    customer ? client.rpc("finance_catalog") : null,
    customer ? client.rpc("finance_my_orders") : null,
    adminClaims ? claimPage(client) : staff ? client.rpc("finance_staff_queue") : null,
    bounds ? client.rpc("finance_report", bounds) : null,
    bounds ? client.rpc("finance_transactions", bounds) : null,
    bounds ? client.rpc("finance_accounting_summary", bounds) : null,
  ]);
  const rawCatalog = catalogResult?.data as Catalog | null;
  const packages = Array.isArray(catalogTerms?.data) ? catalogTerms.data : [];
  const termOffers = new Set(packages.flatMap(pkg =>
    pkg.items?.map((item: {offer: string}) => item.offer) ?? []));
  const catalog = rawCatalog && {
    ...rawCatalog,
    students: familyView ? rawCatalog.students.filter(student=>student.id!==account.user.id) : rawCatalog.students,
    offers: rawCatalog.offers.filter(offer => !termOffers.has(offer.id)),
  };
  const orders: Order[] = ordersResult?.data ?? [];
  const parent=roles.includes("parent");
  if(!embedded&&parent&&query.student!==undefined){
    const family=await loadEnrollmentLearners(client,account.user.id);
    const selected=family.state==="ready"?family.data.find(l=>l.student_id===query.student):null;
    const can=(right:string)=>!!selected&&(selected.guardian_access==null||selected.guardian_access.includes(right));
    if(!selected||!["finance","booking","payments"].some(can))return <main id="main-content"><p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p></main>;
    const student=selected.student_id;
    const [ledger,terms,choices]=await Promise.all([
      can("finance")?client.rpc("family_balances",{p_student:student,p_export:false}):null,
      can("booking")?client.rpc("family_packages"):null,
      can("booking")?client.rpc("family_session_choices"):null
    ]);
    const onlyChild=(x:{student:string})=>x.student===student;
    return <main id="main-content" key={student} className="dashboard-width space-y-4 py-5">
      <h1 className="text-2xl font-bold">الاشتراكات والمدفوعات · {selected.profiles.display_name}</h1>
      {(ledger?.error||terms?.error||choices?.error||catalogResult?.error)&&<p role="alert">تعذّر تحميل بعض بيانات الاشتراك.</p>}
      {can("payments")&&<FamilyStages payer={account.user.id} student={student} methods={catalog?.methods??[]}/>}
      {Array.isArray(ledger?.data)&&<FamilyBalances fixedStudent={student} data={ledger.data.filter(onlyChild)}/>}
      {can("booking")&&catalog&&<FamilyCart students={catalog.students.filter(s=>s.id===student)}
        packages={Array.isArray(terms?.data)?terms.data.filter(onlyChild):[]}
        sessions={Array.isArray(choices?.data)?choices.data.filter(onlyChild):[]}
        offers={catalog.offers.filter(o=>o.kind==="single"&&BigInt(o.price_minor)>BigInt(0))}/>}
      <Link className="block underline" href="/finance?tab=orders">عرض جميع الطلبات المصرّح بها</Link>
    </main>;
  }
  const terms=parent&&activeTab==="orders"?await client.rpc("family_packages"):null;
  const choices=parent&&activeTab==="orders"?await client.rpc("family_session_choices"):null;
  const balances=parent?await client.rpc("family_balances",{p_student:null,p_export:false}):null;
  const rights=parent&&orders.length?await client.rpc("guardian_order_actions"):null;
  const access:Record<string,{child:string;payments:boolean;booking:boolean;exports:boolean}>=rights?.data??{};
  const orderIds=orders.map(o=>o.id);
  const payer=account.user.id;
  async function verifyStatement(){
    "use server";
    const current=await getAccount();
    if(!current?.roles.includes("parent")||current.user.id!==payer)return false;
    const latest=await (await sessionClient())?.rpc("guardian_order_actions");
    return orderIds.every(id=>latest?.data?.[id]?.exports===true);
  }
  const planning=activeTab==="operations"&&roles.includes("admin");
  const planResult=planning||(roles.includes("student")&&orders.length>0)
    ?await client.rpc("student_installments",{p_admin:planning}):null;
  const plans:Plan[]=Array.isArray(planResult?.data)?planResult.data:[];
  const [summary,holds] = customer && orders.length ? await Promise.all([
    client.rpc("booking_payment_summary"),client.rpc("student_term_holds")
  ]) : [null,null];
  const reservations = new Map<string,{expires:string;available:boolean}>(
    Array.isArray(holds?.data)?holds.data.map((h:{booking:string;expires:string;available:boolean})=>[h.booking,h] as const):[]
  );
  const groups = new Map<string,PaymentGroup>(
    Array.isArray(summary?.data) ? summary.data.map((row: PaymentGroup) => [row.order_id,row] as const) : []
  );
  const renderClaim=(claim:Claim)=>(<article key={claim.claim} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{claim.title}</h3>
                <p>{claim.method} · {status(claim.payment_state)} · {egpMinor(claim.payable_minor)}</p>
                <p>رقم الطلب<bdi>{claim.order_id}</bdi></p>
                <p>رقم الدفع<bdi>{claim.claim}</bdi></p>
                {claim.reference_code && <p>المرجع<bdi>{claim.reference_code}</bdi></p>}
                {claim.receipt_key && <ReceiptDownload objectKey={claim.receipt_key} />}
                {roles.includes("admin") && ["pending","under_review"].includes(claim.payment_state) &&
                  <FinanceOperationForm>
                    <input type="hidden" name="p_claim" value={claim.claim}/>
                    <input type="hidden" name="operation" value={claim.payment_state==="pending"?"finance_review_payment":"finance_settle_payment"}/>
                    {claim.payment_state==="under_review" && <>
                      <label>قرار التحصيل<select name="p_confirm" className="field" required defaultValue="">
                        <option value="" disabled>اختر بعد المطابقة</option>
                        <option value="yes">تأكيد استلام المبلغ كاملًا</option><option value="no">رفض الإثبات</option>
                      </select></label>
                      <label>المبلغ المتحقق منه بالقروش<input name="p_verified_minor" className="field" type="number" min="0"/></label>
                    </>}
                    <label>سبب القرار أو دليل المطابقة<input name="p_reason" className="field" required/></label>
                    <button className="min-h-11 underline">{claim.payment_state==="pending"?"بدء المراجعة":"تسجيل قرار مسؤول مستقل"}</button>
                  </FinanceOperationForm>}
              </article>);
  const claims: Claim[] = queueResult?.data ?? [];
  const totals: Report[] = reportResult?.data ?? [];
  const accounting: Accounting[] = accountingResult?.data ?? [];
  const transactions: FinancePosting[] = txResult?.data ?? [];
  const csv = report && !txResult?.error && transactions.length ? financeTransactionsCsv(transactions) : null;
  const failed = [catalogResult, ordersResult, queueResult, reportResult, txResult, accountingResult].some(result => result?.error);

  const operations = staff ? financialOperations.filter(operation =>
    operation.name !== "finance_place_order" && operation.roles.some(role => roles.includes(role))) : [];
  const allTabs = [
    tabs[0],
    ...(customer && !embedded ? [{ key: "orders", label: "طلبات اشتراكات" }] : []),
    ...(staff ? [{ key: "claims", label: "طلبات دفع" }] : []),
    ...(report ? [{ key: "reports", label: "تقارير مالية" }] : []),
    ...(operations.length ? [{ key: "operations", label: "عمليات مباشرة" }] : []),
  ];

  const Container = embedded ? "section" : "main";
  const Heading = embedded ? "h2" : "h1";
  return (
    <Container id={embedded ? "payments" : "main-content"} dir="rtl" className={embedded ? "scroll-mt-28 space-y-5" : "dashboard-width space-y-6 py-5"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading className="text-2xl font-bold">{embedded ? "المدفوعات" : "إدارة الاشتراكات"}</Heading>
          <p className="mt-1 text-sm text-muted-foreground">
            إدارة الاشتراكات وطلبات دفع ومستحقات مدرسين وتقارير مالية
          </p>
        </div>
      </div>

      {failed && (
        <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          تعذّر تحميل بعض البيانات المالية. أعد المحاولة قبل إجراء أي عملية.</p>
      )}
      {showReports && !range && <p role="alert">تعذر تحديد فترة التقرير. اختر تاريخ بداية ونهاية صحيحة.</p>}

      <ScrollableTabs aria-label="أقسام التبويب" className="flex gap-2 overflow-x-auto border-b border-border">
        {allTabs.map((t) => (
          <Link
            key={t.key}
            href={embedded ? "#payments" : { pathname: "/finance", query: { tab: t.key, from: query.from, until: query.until } }}
            aria-current={activeTab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors",
              activeTab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-primary"
            )}
          >
            {t.label}
          </Link>
        ))}
      </ScrollableTabs>
      {/* Overview Tab */}
      {(activeTab === "overview" || (!activeTab || allTabs.length === 0)) && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {customer && (
            <>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">عروض متاحة</p>
                <p className="text-2xl font-bold">{catalogResult?.error ? "—" : catalog?.offers.length ?? 0}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">طلبات</p>
                <p className="text-2xl font-bold">{ordersResult?.error ? "—" : orders.length}</p>
              </div>
            </>
          )}
          {staff && (
            <>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">طلبات دفع</p>
                <p className="text-2xl font-bold">{queueResult?.error ? "—" : claims.length}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">قيد المراجعة</p>
                <p className="text-2xl font-bold">{queueResult?.error ? "—" : claims.filter((c) => c.payment_state === "under_review").length}</p>
              </div>
            </>
          )}
        </section>
      )}

      {/* Orders Tab (Customer) */}
      {parent&&activeTab==="orders"&&<FamilyStages payer={account.user.id} methods={catalog?.methods??[]}/>}
      {parent&&activeTab==="orders"&&(balances?.error||!Array.isArray(balances?.data)?<p role="alert">تعذّر تحميل كشف التزامات الأبناء.</p>:<FamilyBalances data={balances.data}/>)}
      {(embedded || activeTab === "orders") && customer && (
        <section className="space-y-5">
          {embedded && <Link href="/student/subscriptions" className="inline-flex min-h-11 items-center text-primary underline">الحجز والاشتراكات</Link>}
          {!embedded && <>
          {catalogTerms?.error && <p role="alert">تعذر تحميل باقات الترم. أعد المحاولة لاحقًا.</p>}
          {packages.length > 0 && <TermForm admin={false} packages={packages}/>}
          <div className="soft-card space-y-4 p-4">
            {roles.includes("student") && <section className="space-y-2">
              <h2 className="font-bold">سجل اشتراكاتي</h2>
              {!catalog?.subscriptions ? <p role="alert">تعذّر تحميل سجل الاشتراكات.</p> :
                !catalog.subscriptions.length ? <p>لا توجد اشتراكات مسجلة.</p> :
                catalog.subscriptions.map((entry, index) => <article key={index} className="border-b py-2">
                  <h3>{{ course: "مقرر", group: "مجموعة", remedial: "تقوية" }[entry.kind]} · {entry.title}</h3>
                  <p>{status(entry.state)} · {new Date(entry.starts_at).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })} — {new Date(entry.ends_at).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })}</p>
                </article>)}
            </section>}
            <h2 className="font-bold">عروض متاحة</h2>
            {!catalogResult?.error && !packages.length && !catalog?.offers.length && <p className="text-sm text-muted-foreground">لا توجد عروض متاحة.</p>}
            {terms?.error&&<p role="alert">تعذّر تحميل باقات الأسرة.</p>}
            {choices?.error&&<p role="alert">تعذر تحميل حصص التقوية.</p>}
            {parent&&catalog&&<FamilyCart packages={Array.isArray(terms?.data)?terms.data:[]} sessions={Array.isArray(choices?.data)?choices.data:[]} students={catalog.students} offers={catalog.offers.filter(o=>o.kind==="single"&&BigInt(o.price_minor)>BigInt(0))}/>}
            {catalog?.offers.map((offer) => (
              <article key={offer.id} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{offer.title} · {offer.course_title}</h3>
                <p>{egpMinor(offer.price_minor)} · مدة الاشتراك {offer.duration_days} يوم</p>
                <FinanceOperationForm>
                  <input type="hidden" name="operation" value="finance_place_order" />
                  <input type="hidden" name="p_offer" value={offer.id} />
                  <input type="hidden" name="p_request" value={randomUUID()} />
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">الطالب المستفيد</span>
                    <select className="field" name="p_student" required defaultValue={catalog.students.length === 1 ? catalog.students[0].id : ""}>
                      <option value="" disabled>{catalog.students.length ? "اختر الطالب" : "لا يوجد طالب متاح"}</option>
                      {catalog.students.map((student) => (
                        <option key={student.id} value={student.id}>{student.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">كود الخصم (اختياري)</span>
                    <input className="field" name="p_code" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">تجديد طلب سابق</span>
                    <select className="field" name="p_renewal">
                      <option value="">اشتراك جديد</option>
            {orders.map((order) => (
                        <option key={order.id} value={order.id}>{order.title} · {order.id}</option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" className={button} disabled={!catalog.students.length || !!ordersResult?.error}>تسجيل طلب</button>
                </FinanceOperationForm>
              </article>
            ))}
          </div>

          </>}
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">طلبات اشتراكات</h2>
            {!ordersResult?.error && !orders.length && <p className="text-sm text-muted-foreground">لا توجد طلبات مسجلة.</p>}
            {summary?.error && <p role="alert">تعذر التحقق من إجمالي الحجز. لا ترسل دفعة قبل إعادة التحميل.</p>}
            {!ordersResult?.error&&<StatementExport check={parent?orderIds.every(id=>access[id]?.exports)?verifyStatement:false:undefined} title="كشف الطلبات والمدفوعات" columns={["رقم الطلب","الخدمة","السعر","الخصم","المستحق","الدفع","الاشتراك"]} rows={orders.map(o=>[o.id,o.title,egpMinor(o.price_minor),egpMinor(o.discount_minor),egpMinor(o.payable_minor),status(o.payment_state),status(o.subscription_state)])}/>}
            {planResult?.error&&<p role="alert">تعذر التحقق من خطط السداد.</p>}
            {plans.map(plan=><SubjectPlan key={plan.booking} plan={plan} payer={account.user.id} methods={catalog?.methods??[]}/>)}
            {orders.map((order) => {
              const group = groups.get(order.id);
              const seat=group && reservations.get(group.booking);
              const collecting=plans.some(p=>p.booking===group?.booking&&p.lines.some(l=>l.payment!=="none"));
              const collect = !collecting && !summary?.error && (!group || group.first_paid_item === order.id);
              return (
              <article id={"order-"+order.id} key={order.id} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{order.title}</h3>
                {parent&&access[order.id]&&<p>الابن {access[order.id].child}</p>}
                {group && <p>الحجز <bdi className="break-all">{group.booking}</bdi> · عدد البنود {group.items}
                  {" · "}إجمالي الحجز {egpMinor(group.total_minor)}
                  {group.items>1 && " · إثبات دفع واحد لكل بنود الحجز"}</p>}
                <p>{status(order.subscription_state)} · الدفع {status(order.payment_state)}</p>
                <p>سعر {egpMinor(order.price_minor)} · خصم {egpMinor(order.discount_minor)} · مستحق {egpMinor(order.payable_minor)}</p>
                <bdi className="break-all">{order.id}</bdi>
                {order.ends_at && <p>تاريخ الانتهاء <time dateTime={order.ends_at}>{order.ends_at}</time></p>}
                {collect && (!parent||access[order.id]?.booking) && order.subscription_state === "pending_payment" && ["none","rejected"].includes(order.payment_state) &&
                  <FinanceOperationForm>
                    <input type="hidden" name="operation" value="finance_cancel_order" />
                    <input type="hidden" name="p_order" value={order.id} />
                    <label>سبب الإلغاء<input className="field" name="p_reason" required /></label>
                    <label><input type="checkbox" required /> أوافق على إلغاء الطلب وكل بنود الحجز المرتبطة به قبل الدفع</label>
                    <button type="submit" className="min-h-11 rounded-lg border">إلغاء الحجز غير المدفوع بالكامل</button>
                  </FinanceOperationForm>}
                {collect && group && holds?.error && <p role="alert">تعذر التحقق من مهلة الحجز.</p>}
                {collect && seat && order.subscription_state==="pending_payment" && ["none","rejected"].includes(order.payment_state) &&
                  <p>{seat.available?"المقعد محجوز حتى "+new Date(seat.expires).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})+" بتوقيت القاهرة":"انتهت المهلة. إذا لم تدفع، ألغِ الحجز واطلب سعرًا جديدًا. إذا دفعت تواصل مع الدعم."}</p>}
                {collect && (!parent||access[order.id]?.payments) && (!group||(!holds?.error&&seat?.available!==false)) && order.subscription_state === "pending_payment" &&
                  (order.payment_state === "none" || order.payment_state === "rejected") &&
                  !!catalog?.methods.length && (
                    <FilePayment order={order.id} payer={account.user.id} methods={catalog.methods} />
                  )}
              </article>
            );})}
          </div>
        </section>
      )}
      {(embedded || activeTab === "orders") && customer && <RefundPanel />}
      {activeTab === "claims" && roles.includes("admin") && <RefundPanel staff />}
      {/* Claims Tab (Staff) */}
      {activeTab === "claims" && staff && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">طلبات دفع في انتظار المراجعة</h2>
            {!adminClaims && !queueResult?.error && !claims.length && <p className="text-sm text-muted-foreground">لا توجد طلبات في الانتظار.</p>}
            {adminClaims ? !queueResult?.error&&<AdminRecords detailSize="xl" label="طلبات الدفع" total={queueResult?.count??null} search="العنوان أو مرجع الدفع أو رقم الطلب"
              filters={[{key:"state",label:"حالة الدفع",values:{pending:status("pending"),under_review:status("under_review")}}]}
              columns={[{label:"الطلب",sort:"title"},{label:"الطريقة"},{label:"الحالة"},{label:"المبلغ",numeric:true}]}
              rows={claims.map(c=>({id:c.claim,title:c.title,cells:[c.title,c.method,status(c.payment_state),egpMinor(c.payable_minor)],details:renderClaim(c)}))}/> : claims.map(renderClaim)}
          </div>
        </section>
      )}

      {/* Reports Tab (Staff/Admin/Manager) */}
      {activeTab === "reports" && report && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">تحصيلات ومستحقات مالية حسب الفترة</h2>
            <p className="text-sm text-muted-foreground">يتم عرض البيانات المالية والإيرادات المعترف بها.</p>
            <FilterForm keys={["from","until"]} className="flex flex-wrap gap-2">
              <input type="hidden" name="tab" value="reports" />
              <label className="grid gap-1">
                <span className="text-sm font-semibold">من</span>
                <input type="date" name="from" className="field" defaultValue={range?.from.slice(0, 10) ?? query.from} required />
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">إلى (اختياري)</span>
                <input type="date" name="until" className="field" defaultValue={range?.until.slice(0, 10) ?? query.until} />
              </label>
              <button className={button}>تطبيق الفترة</button>
            </FilterForm>
            {range && !reportResult?.error && !totals.length && <p className="text-sm text-muted-foreground">لا توجد نتائج في الفترة المحددة.</p>}
            {totals.map((total) => (
              <article key={`${total.course}:${total.group_id}`} className="border-b border-border pb-4 last:border-0">
                <bdi>{total.course}{total.group_id && ` · ${total.group_id}`}</bdi>
                  <p className="text-sm text-muted-foreground">
                  التحصيل {egpMinor(total.collections)} · الخصم {egpMinor(total.discounts)} · الاسترداد {egpMinor(total.refunds)} · الصافي {egpMinor(total.net_collections)}</p>
                  <p className="text-sm text-muted-foreground">
                  المستحقات {egpMinor(total.teacher_liabilities)} · الصرف {egpMinor(total.payouts)} · المصروفات {egpMinor(total.expenses)}
                </p>
              </article>
            ))}
            {accounting.map((item) => (
              <article key={`recognition:${item.course}:${item.group_id}`} className="border-b border-border pb-4 last:border-0">
                <bdi>{item.course}{item.group_id && ` · ${item.group_id}`}</bdi>
                  <p className="text-sm text-muted-foreground">
                  الإيرادات المعترف بها {egpMinor(item.recognized_minor)} · الطلبات غير المحصلة {egpMinor(item.outstanding_payables_minor)}
                </p>
              </article>
            ))}
            {csv && (
              <a
                download="liveschool-finance.csv"
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
                className="text-primary underline"
              >تحميل التقرير CSV</a>
            )}
          </div>
        </section>
      )}

      {/* Operations Tab (Staff) */}
      {activeTab === "operations" && roles.includes("admin") && <><TermForm admin packages={[]}/><SiblingSettings/>{planResult?.error&&<p role="alert">تعذر تحميل الحجوزات المؤهلة للتقسيط.</p>}{plans.map(plan=><PublishPlan key={plan.booking} plan={plan}/>)}<SettlementQueue query={query}/></>}
      {activeTab === "operations" && roles.includes("admin") && <PeriodReconciliation />}
      {activeTab === "operations" && roles.includes("admin") && <><TransferStatement admin /><TeacherReviews query={query} admin area="destination" /><OperationHistory view="admin" kind="inquiry" /></>}
      {activeTab === "operations" && operations.length > 0 && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">عمليات مباشرة</h2>
            {operations
              .map((operation) => (
                <details key={operation.name} className="border-b border-border py-3">
                  <summary className="cursor-pointer font-semibold">{operation.label}</summary>
                  <FinanceOperationForm>
                    <input type="hidden" name="operation" value={operation.name} />
                    {operation.fields.map((field) =>
                      field.key === "p_request" ? (
                        <input key={field.key} type="hidden" name={field.key} value={randomUUID()} />
                      ) : (
                        <label key={field.key} className="grid gap-1">
                          <span className="text-sm font-semibold">{field.label}</span>{field.kind === "date" && " (التاريخ)"}
                          {field.kind === "boolean" ? (
                            <select name={field.key} className="field" required defaultValue="">
                              <option value="" disabled>اختر القرار</option>
                              <option value="no">لا</option>
                              <option value="yes">نعم</option>
                            </select>
                          ) : (
                            <input
                              name={field.key}
                              className="field"
                              type={field.kind === "number" ? "number" : field.kind === "date" ? "datetime-local" : "text"}
                              required={!field.optional}
                              dir={field.kind === "date" ? "ltr" : undefined}
                            />
                          )}
                        </label>
                      )
                    )}
                    <button className={button}>تأكيد العملية</button>
                  </FinanceOperationForm>
                </details>
              ))}
          </div>
        </section>
      )}

      {/* Empty state for tabs not available to user role */}
      {(activeTab === "orders" && !customer) ||
        (activeTab === "claims" && !staff) ||
        (activeTab === "reports" && !report) ||
        (activeTab === "operations" && !operations.length)
        ? (
          <div className="soft-card p-4 rounded-lg border border-destructive/50 bg-destructive/5">
            <p className="text-sm text-destructive">غير متاح لدورك.</p>
          </div>
        )
        : null}
    </Container>
  );
}

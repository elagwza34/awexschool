
import { dashboardFor } from "@/features/auth/dashboard-roles";
import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { financialOperations } from "@/features/finance/operations";
import { FinanceOperationForm } from "@/features/finance/operation-form";
import { egpMinor } from "@/features/finance/money";
import { financeReportRange, financeTransactionsCsv, type FinancePosting } from "@/features/finance/export";
import { FilePayment, ReceiptDownload } from "@/features/finance/payment-form";
import { cn } from "@/shared/utils/class-names";
import Link from "next/link";

type Catalog = {
  students: { id: string; name: string }[];
  offers: { id: string; title: string; price_minor: string; course_title: string; duration_days: number }[];
  methods: { id: string; kind: string; label: string; instructions: string }[];
};
type Order = { id: string; title: string; price_minor: number; discount_minor: number; payable_minor: number; payment_state: string; subscription_state: string; ends_at: string | null };
type Claim = { claim: string; order_id: string; title: string; payment_state: string; payable_minor: string; method: string; reference_code: string | null; receipt_key: string | null };
type Teacher = { id: string; course_title: string; amount_minor: number; status: string; payout_minor: number | null };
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
  { key: "earnings", label: "مستحقات مدرسين" },
  { key: "reports", label: "تقارير مالية" },
  { key: "operations", label: "عمليات مباشرة" },
];

export async function FinanceWorkspace({ searchParams, embedded = false }: { searchParams?: Promise<{ from?: string; until?: string; tab?: string }>; embedded?: boolean }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams ?? Promise.resolve({ from: undefined, until: undefined, tab: undefined })]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  if (embedded && !account.roles.includes("student")) return null;
  if (!embedded && dashboardFor(account.roles) === "/student") redirect("/account#payments");
  const roles = embedded ? ["student"] : account.roles;
  const customer = roles.some(role => role === "student" || role === "parent");
  const staff = roles.some(role => ["admin", "manager", "customer_service"].includes(role));
  const teacher = roles.includes("teacher");
  if (!customer && !staff && !teacher) notFound();
  const report = roles.some(role => ["admin", "manager"].includes(role));
  const activeTab = tabs.find((t) => t.key === query.tab)?.key ?? "overview";
  const showReports = report && activeTab === "reports";
  const clock = showReports && (query.from === undefined || !query.until)
    ? await client.rpc("finance_report_clock") : null;
  const range = showReports ? financeReportRange(query.from, query.until === "" ? undefined : query.until,
    clock && !clock.error && clock.data != null ? Number(clock.data) : null) : null;
  const bounds = range ? { p_from: range.from, p_until: range.until } : null;
  const [catalogResult, ordersResult, queueResult, statementResult, reportResult, txResult, accountingResult] = await Promise.all([
    customer ? client.rpc("finance_catalog") : null,
    customer ? client.rpc("finance_my_orders") : null,
    staff ? client.rpc("finance_staff_queue") : null,
    teacher ? client.rpc("finance_teacher_statement") : null,
    bounds ? client.rpc("finance_report", bounds) : null,
    bounds ? client.rpc("finance_transactions", bounds) : null,
    bounds ? client.rpc("finance_accounting_summary", bounds) : null,
  ]);
  const catalog = catalogResult?.data as Catalog | null;
  const orders: Order[] = ordersResult?.data ?? [];
  const claims: Claim[] = queueResult?.data ?? [];
  const earnings: Teacher[] = statementResult?.data ?? [];
  const totals: Report[] = reportResult?.data ?? [];
  const accounting: Accounting[] = accountingResult?.data ?? [];
  const transactions: FinancePosting[] = txResult?.data ?? [];
  const csv = report && !txResult?.error && transactions.length ? financeTransactionsCsv(transactions) : null;
  const failed = [catalogResult, ordersResult, queueResult, statementResult, reportResult, txResult, accountingResult].some(result => result?.error);

  const operations = staff ? financialOperations.filter(operation =>
    operation.name !== "finance_place_order" && operation.roles.some(role => roles.includes(role))) : [];
  const allTabs = [
    tabs[0],
    ...(customer && !embedded ? [{ key: "orders", label: "طلبات اشتراكات" }] : []),
    ...(staff ? [{ key: "claims", label: "طلبات دفع" }] : []),
    ...(report ? [{ key: "reports", label: "تقارير مالية" }] : []),
    ...(teacher ? [{ key: "earnings", label: "مستحقات" }] : []),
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

      <nav aria-label="أقسام التبويب" className="flex gap-2 overflow-x-auto border-b border-border">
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
      </nav>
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
          {teacher && (
            <>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">مستحقات</p>
                <p className="text-2xl font-bold">{statementResult?.error ? "—" : earnings.length}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">إجمالي المستحقات</p>
                <p className="text-2xl font-bold">{statementResult?.error ? "—" : egpMinor(earnings.reduce((sum, e) => sum + BigInt(e.amount_minor), BigInt(0)))}</p>
              </div>
            </>
          )}
        </section>
      )}

      {/* Orders Tab (Customer) */}
      {(embedded || activeTab === "orders") && customer && (
        <section className="space-y-5">
          <div className="soft-card space-y-4 p-4">
            <h2 className="font-bold">عروض متاحة</h2>
            {!catalogResult?.error && !catalog?.offers.length && <p className="text-sm text-muted-foreground">لا توجد عروض متاحة.</p>}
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

          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">طلبات اشتراكات</h2>
            {!ordersResult?.error && !orders.length && <p className="text-sm text-muted-foreground">لا توجد طلبات مسجلة.</p>}
            {orders.map((order) => (
              <article key={order.id} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{order.title}</h3>
                <p>{status(order.subscription_state)} · الدفع {status(order.payment_state)}</p>
                <p>سعر {egpMinor(order.price_minor)} · خصم {egpMinor(order.discount_minor)} · مستحق {egpMinor(order.payable_minor)}</p>
                <bdi className="break-all">{order.id}</bdi>
                {order.ends_at && <p>تاريخ الانتهاء <time dateTime={order.ends_at}>{order.ends_at}</time></p>}
                {order.subscription_state === "pending_payment" &&
                  (order.payment_state === "none" || order.payment_state === "rejected") &&
                  !!catalog?.methods.length && (
                    <FilePayment order={order.id} payer={account.user.id} methods={catalog.methods} />
                  )}
              </article>
            ))}
          </div>
        </section>
      )}
      {/* Claims Tab (Staff) */}
      {activeTab === "claims" && staff && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">طلبات دفع في انتظار المراجعة</h2>
            {!queueResult?.error && !claims.length && <p className="text-sm text-muted-foreground">لا توجد طلبات في الانتظار.</p>}
            {claims.map((claim) => (
              <article key={claim.claim} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{claim.title}</h3>
                <p>{claim.method} · {status(claim.payment_state)} · {egpMinor(claim.payable_minor)}</p>
                <p>رقم الطلب<bdi>{claim.order_id}</bdi></p>
                <p>رقم الدفع<bdi>{claim.claim}</bdi></p>
                {claim.reference_code && <p>المرجع<bdi>{claim.reference_code}</bdi></p>}
                {claim.receipt_key && <ReceiptDownload objectKey={claim.receipt_key} />}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Earnings Tab (Teacher) */}
      {activeTab === "earnings" && teacher && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">مستحقات مدرسين</h2>
            {!statementResult?.error && !earnings.length && <p className="text-sm text-muted-foreground">لا توجد مستحقات في هذا السجل.</p>}
            {earnings.map((earning) => (
              <p key={earning.id} className="text-sm">
                {earning.course_title} · {status(earning.status)} · {egpMinor(earning.amount_minor)}
                {earning.payout_minor !== null && ` · مبلغ الصرف ${egpMinor(earning.payout_minor)}`}
              </p>
            ))}
          </div>
        </section>
      )}
      {/* Reports Tab (Staff/Admin/Manager) */}
      {activeTab === "reports" && report && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">تحصيلات ومستحقات مالية حسب الفترة</h2>
            <p className="text-sm text-muted-foreground">يتم عرض البيانات المالية والإيرادات المعترف بها.</p>
            <form className="flex flex-wrap gap-2">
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
            </form>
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
                            <select name={field.key} className="field">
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
        (activeTab === "earnings" && !teacher) ||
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

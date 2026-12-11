"use client";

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
  pending_payment: "با� تظار ا�دفع", pending_academic_approval: "با� تظار ا��&��اف�ة ا�أْاد�`�&�`ة", active: "� شط", expired: "�&� ت�!�`", suspended: "�&ع���",
  cancelled: "�&�غ�0", refunded: "�&سترد", scheduled: "�`بدأ �اح��9ا", pending: "جد�`د", under_review: "��`د ا��&راجعة", confirmed: "�&ؤْد", rejected: "�&رف��ض",
  none: "د���  ط�ب دفع", partially_refunded: "�&سترد جزئ�`�9ا", fully_refunded: "�&سترد با�ْا�&�", approved: "�&عت�&د", settled: "ت�& ا�صرف",
};
const button = "min-h-11 rounded-lg bg-primary px-4 text-primary-foreground";
function status(key: string) { return labels[key] ?? key; }

const tabs = [
  { key: "overview", label: "� ظرة عا�&ة" },
  { key: "orders", label: "ا�ط�بات ��ا�اشتراْات" },
  { key: "claims", label: "ط�بات ا�دفع" },
  { key: "earnings", label: "�&ستح�ات ا��&درس�`� " },
  { key: "reports", label: "ا�ت�ار�`ر ا��&ا��`ة" },
  { key: "operations", label: "ا�ع�&��`ات ا��&باشرة" },
];

export async function FinanceWorkspace({ searchParams, embedded = false }: { searchParams?: Promise<{ from?: string; until?: string; tab?: string; status?: string }>; embedded?: boolean }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams ?? Promise.resolve({ from: undefined, until: undefined, tab: undefined, status: undefined })]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  if (embedded && !account.roles.includes("student")) return null;
  if (!embedded && dashboardFor(account.roles) === "/student") redirect("/account#payments");
  const roles = embedded ? ["student"] : account.roles;
  const customer = roles.some(role => role === "student" || role === "parent");
  const staff = roles.some(role => ["admin", "manager", "customer_service"].includes(role));
  const teacher = roles.includes("teacher");
  if (!customer && !staff && !teacher) notFound();
  const report = roles.some(role => ["admin", "manager"].includes(role));
  const clock = report && (query.from === undefined || query.until === undefined)
    ? await client.rpc("finance_report_clock") : null;
  const range = report ? financeReportRange(query.from, query.until,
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

  const activeTab = tabs.find((t) => t.key === query.tab)?.key ?? "overview";
  const allTabs = [
    ...(customer ? [{ key: "overview", label: "� ظرة عا�&ة" }, { key: "orders", label: "ا�ط�بات ��ا�اشتراْات" }] : []),
    ...(staff ? [{ key: "claims", label: "ط�بات ا�دفع" }, { key: "reports", label: "ا�ت�ار�`ر ا��&ا��`ة" }] : []),
    ...(teacher ? [{ key: "earnings", label: "�&ستح�ات�`" }] : []),
    ...(staff ? [{ key: "operations", label: "ا�ع�&��`ات ا��&باشرة" }] : []),
  ];

  const Container = embedded ? "section" : "main";
  const Heading = embedded ? "h2" : "h1";
  return (
    <Container id={embedded ? "payments" : "main-content"} dir="rtl" className={embedded ? "scroll-mt-28 space-y-5" : "dashboard-width space-y-6 py-5"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading className="text-2xl font-bold">{embedded ? "ا��&دف��عات" : "ا�اشتراْات ��ا��&عا�&�ات ا��&ا��`ة"}</Heading>
          <p className="mt-1 text-sm text-muted-foreground">
            إدارة ا�اشتراْات�R ط�بات ا�دفع�R �&ستح�ات ا��&درس�`� �R ��ا�ت�ار�`ر ا��&ا��`ة
          </p>
        </div>
      </div>

      {(failed || query.status === "failed") && (
        <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          تعذ�ر إْ�&ا� ا�ط�ب. تح�� �&�  ا�ب�`ا� ات ��ا�ص�اح�`ات.
        </p>
      )}
      {query.status === "saved" && (
        <p role="status" className="rounded-lg border border-success/50 bg-success/10 p-3 text-sm text-success">ت�& ا�حفظ.</p>
      )}
      {report && !range && <p role="alert">تعذ�ر تحد�`د فترة ا�ت�ر�`ر. اختر تار�`خ بدا�`ة ��� �!ا�`ة صا�ح�`� .</p>}

      <nav aria-label="أ�سا�& ا��&ا��`ة" className="flex gap-2 overflow-x-auto border-b border-border">
        {allTabs.map((t) => (
          <Link
            key={t.key}
            href={`/finance?tab=${t.key}${query.from ? `&from=${query.from}` : ""}${query.until ? `&until=${query.until}` : ""}`}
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
                <p className="text-sm text-muted-foreground">ا�عر��ض ا��&تاحة</p>
                <p className="text-2xl font-bold">{catalog?.offers.length ?? 0}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">ط�بات�`</p>
                <p className="text-2xl font-bold">{orders.length}</p>
              </div>
            </>
          )}
          {staff && (
            <>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">ط�بات ا�دفع</p>
                <p className="text-2xl font-bold">{claims.length}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">��`د ا��&راجعة</p>
                <p className="text-2xl font-bold">{claims.filter((c) => c.payment_state === "under_review").length}</p>
              </div>
            </>
          )}
          {teacher && (
            <>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">ا��&ستح�ات</p>
                <p className="text-2xl font-bold">{earnings.length}</p>
              </div>
              <div className="soft-card p-4">
                <p className="text-sm text-muted-foreground">إج�&ا��` ا��&ستح�</p>
                <p className="text-2xl font-bold">{egpMinor(earnings.reduce((sum, e) => sum + e.amount_minor, 0))}</p>
              </div>
            </>
          )}
        </section>
      )}

      {/* Orders Tab (Customer) */}
      {activeTab === "orders" && customer && (
        <section className="space-y-5">
          <div className="soft-card space-y-4 p-4">
            <h2 className="font-bold">ا�عر��ض ا��&تاحة</h2>
            {!catalog?.offers.length && <p className="text-sm text-muted-foreground">�ا ت��جد عر��ض �&� ش��رة.</p>}
            {catalog?.offers.map((offer) => (
              <article key={offer.id} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{offer.title} · {offer.course_title}</h3>
                <p>{egpMinor(offer.price_minor)} · {offer.duration_days} �`���&</p>
                <FinanceOperationForm>
                  <input type="hidden" name="operation" value="finance_place_order" />
                  <input type="hidden" name="p_offer" value={offer.id} />
                  <input type="hidden" name="p_request" value={randomUUID()} />
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">ا��&تع��&</span>
                    <select className="field" name="p_student" required>
                      {catalog.students.map((student) => (
                        <option key={student.id} value={student.id}>{student.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">ْ��ب���  اخت�`ار�`</span>
                    <input className="field" name="p_code" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">تجد�`د ط�ب ساب�</span>
                    <select className="field" name="p_renewal">
                      <option value="">ط�ب جد�`د</option>
                      {orders.map((order) => (
                        <option key={order.id} value={order.id}>{order.title} · {order.id}</option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" className={button}>تسج�`� ا�ط�ب</button>
                </FinanceOperationForm>
              </article>
            ))}
          </div>

          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">ط�بات�` ��اشتراْات�`</h2>
            {!orders.length && <p className="text-sm text-muted-foreground">�ا ت��جد ط�بات �&سج��ة.</p>}
            {orders.map((order) => (
              <article key={order.id} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{order.title}</h3>
                <p>{status(order.subscription_state)} · ا�دفع {status(order.payment_state)}</p>
                <p>ا�سعر {egpMinor(order.price_minor)} · ا�خص�& {egpMinor(order.discount_minor)} · ا��&ط���ب {egpMinor(order.payable_minor)}</p>
                <bdi>{order.id}</bdi>
                {order.ends_at && <p>ا� ت�!اء ا��&دة <time dateTime={order.ends_at}>{order.ends_at}</time></p>}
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
            <h2 className="font-bold">ط�بات ا�دفع ف�` � طا� ص�اح�`اتْ</h2>
            {!claims.length && <p className="text-sm text-muted-foreground">�ا ت��جد ط�بات ف�` ا�� طا�.</p>}
            {claims.map((claim) => (
              <article key={claim.claim} className="space-y-2 border-b border-border py-3">
                <h3 className="font-semibold">{claim.title}</h3>
                <p>{claim.method} · {status(claim.payment_state)} · {egpMinor(claim.payable_minor)}</p>
                <p>�&عر�ف ا�ط�ب <bdi>{claim.order_id}</bdi></p>
                <p>�&عر�ف ا�دفع <bdi>{claim.claim}</bdi></p>
                {claim.reference_code && <p>ا��&رجع <bdi>{claim.reference_code}</bdi></p>}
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
            <h2 className="font-bold">�&ستح�ات�` ��صرف�`</h2>
            {!earnings.length && <p className="text-sm text-muted-foreground">�ا ت��جد �&ستح�ات ف�` �!ذا ا�سج�.</p>}
            {earnings.map((earning) => (
              <p key={earning.id} className="text-sm">
                {earning.course_title} · {status(earning.status)} · {egpMinor(earning.amount_minor)}
                {earning.payout_minor !== null && ` · اعت�&اد ا�صرف ${egpMinor(earning.payout_minor)}`}
              </p>
            ))}
          </div>
        </section>
      )}
      {/* Reports Tab (Staff/Admin/Manager) */}
      {activeTab === "reports" && report && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">تحص�`�ات � �د�`ة ���&ستح�ات حسب ا�فترة</h2>
            <p className="text-sm text-muted-foreground">
              سج� تشغ�`��`. تُعرض ا�تحص�`�ات ا�� �د�`ة ��ا�إ�`رادات ا��&عترف ب�!ا ْ��R� ع��0 حدة.
            </p>
            <form className="flex flex-wrap gap-2">
              <label className="grid gap-1">
                <span className="text-sm font-semibold">�&� </span>
                <input type="date" name="from" className="field" defaultValue={range?.from.slice(0, 10) ?? query.from} required />
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">إ��0 (غ�`ر شا�&�)</span>
                <input type="date" name="until" className="field" defaultValue={range?.until.slice(0, 10) ?? query.until} required />
              </label>
              <button className={button}>تطب�`� ا�فترة</button>
            </form>
            {range && !reportResult?.error && !totals.length && <p className="text-sm text-muted-foreground">�ا ت��جد ��`��د ف�` ا�فترة ا��&حددة.</p>}
            {totals.map((total) => (
              <article key={`${total.course}:${total.group_id}`} className="border-b border-border pb-4 last:border-0">
                <bdi>{total.course}{total.group_id && ` · ${total.group_id}`}</bdi>
                <p className="text-sm text-muted-foreground">
                  ا�تحص�`� {egpMinor(total.collections)} · ا�خص�& {egpMinor(total.discounts)} · ا�استرداد {egpMinor(total.refunds)} · ا�صاف�` {egpMinor(total.net_collections)}
                </p>
                <p className="text-sm text-muted-foreground">
                  ا��&ستح�ات {egpMinor(total.teacher_liabilities)} · ا�صرف {egpMinor(total.payouts)} · ا��&صر��فات {egpMinor(total.expenses)}
                </p>
              </article>
            ))}
            {accounting.map((item) => (
              <article key={`recognition:${item.course}:${item.group_id}`} className="border-b border-border pb-4 last:border-0">
                <bdi>{item.course}{item.group_id && ` · ${item.group_id}`}</bdi>
                <p className="text-sm text-muted-foreground">
                  ا�إ�`راد ا��&عترف ب�! {egpMinor(item.recognized_minor)} · ا�ط�بات غ�`ر ا��&حص��ة {egpMinor(item.outstanding_payables_minor)}
                </p>
              </article>
            ))}
            {csv && (
              <a
                download="liveschool-finance.csv"
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
                className="text-primary underline"
              >
                ت� ز�`� ا���`��د CSV
              </a>
            )}
          </div>
        </section>
      )}

      {/* Operations Tab (Staff) */}
      {activeTab === "operations" && staff && (
        <section className="space-y-5">
          <div className="soft-card space-y-3 p-4">
            <h2 className="font-bold">ا�ع�&��`ات ا��&باشرة</h2>
            {financialOperations
              .filter((operation) => operation.roles.some((role) => roles.includes(role)) && operation.name !== "finance_place_order")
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
                          <span className="text-sm font-semibold">{field.label}</span>{field.kind === "date" && " (ا��ا�!رة)"}
                          {field.kind === "boolean" ? (
                            <select name={field.key} className="field">
                              <option value="no">�ا</option>
                              <option value="yes">� ع�&</option>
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
                    <button className={button}>*#CJ/ 'D9EDJ)</button>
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
        (activeTab === "operations" && !staff)
        ? (
          <div className="soft-card p-4 rounded-lg border border-destructive/50 bg-destructive/5">
            <p className="text-sm text-destructive">G0' 'DB3E :J1 E*'- D/H1C 'D-'DJ.</p>
          </div>
        )
        : null}
    </Container>
  );
}
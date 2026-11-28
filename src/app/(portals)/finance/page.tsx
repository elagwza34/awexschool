import { randomUUID } from "node:crypto";
import { notFound,redirect } from "next/navigation";
import { getAccount,sessionClient } from "@/features/auth/supabase-server";
import { financialOperations } from "@/features/finance/operations";
import { runFinance } from "@/features/finance/actions";
import { egpMinor } from "@/features/finance/money";
import { FilePayment,ReceiptDownload } from "@/features/finance/payment-form";

type Catalog = {
  students: {id: string;name: string}[];
  offers: {id: string;title: string;price_minor: string;course_title: string;duration_days: number}[];
  methods: {id: string;kind: string;label: string;instructions: string}[];
};
type Order = {id: string; title: string; price_minor: number; discount_minor: number; payable_minor: number; payment_state:string; subscription_state:string; ends_at:string | null};
type Claim = {claim:string;order_id:string;title:string;payment_state:string;payable_minor:string;method:string;reference_code:string|null;receipt_key:string|null};
type Teacher = {id:string;course_title:string;amount_minor:number;status:string;payout_minor:number|null};
type Posting = {id:number;course:string;group_id:string|null;kind:string;amount_minor:string;currency:string;posted_at:string};
type Accounting = {course:string;group_id:string|null;recognized_minor:string;outstanding_payables_minor:string};
type Report = {course:string;group_id:string|null;collections:string;discounts:string;refunds:string;net_collections:string;teacher_liabilities:string;payouts:string;expenses:string};
const labels: Record<string,string> = {
 pending_payment:"بانتظار الدفع",pending_academic_approval:"بانتظار الموافقة الأكاديمية",active:"نشط",expired:"منتهي",suspended:"معلّق",
 cancelled:"ملغى",refunded:"مسترد",scheduled:"يبدأ لاحقًا",pending:"جديد",under_review:"قيد المراجعة",confirmed:"مؤكد",rejected:"مرفوض",
 none:"دون طلب دفع",partially_refunded:"مسترد جزئيًا",fully_refunded:"مسترد بالكامل",approved:"معتمد",settled:"تم الصرف",
};
const button="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground";
function status(key:string){return labels[key] ?? key;}
function date(raw:string | undefined,fallback:Date){
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && Number.isFinite(Date.parse(raw)) ? new Date(raw) : fallback;
}

export default async function FinancePage({searchParams}:{searchParams:Promise<{status?:string;record?:string;from?:string;until?:string}>}) {
  const [account,client,query]=await Promise.all([getAccount(),sessionClient(),searchParams]);
  if(!account || !client) redirect("/login?next=%2Ffinance");
  const roles=account.roles;
  const customer=roles.some(role=>role==="student"||role==="parent");
  const staff=roles.some(role=>["owner","admin","manager","customer_service"].includes(role));
  const teacher=roles.includes("teacher");
  if(!customer&&!staff&&!teacher) notFound();
  const report=roles.some(role=>["owner","admin","manager"].includes(role));
  const clock = Number((await client.rpc("finance_report_clock")).data ?? 0);
  const from=date(query.from,new Date(clock-30*86400000)).toISOString();
  const until=date(query.until,new Date(clock+86400000)).toISOString();
  const [catalogResult,ordersResult,queueResult,statementResult,reportResult,txResult,accountingResult]=await Promise.all([
    customer?client.rpc("finance_catalog"):null, customer?client.rpc("finance_my_orders"):null,
    staff?client.rpc("finance_staff_queue"):null, teacher?client.rpc("finance_teacher_statement"):null,
    report?client.rpc("finance_report",{p_from:from,p_until:until}):null,
    report?client.rpc("finance_transactions",{p_from:from,p_until:until}):null,
    report?client.rpc("finance_accounting_summary",{p_from:from,p_until:until}):null,
  ]);
  const catalog=catalogResult?.data as Catalog | null;
  const orders:Order[]=ordersResult?.data??[];
  const claims:Claim[]=queueResult?.data??[];
  const earnings:Teacher[]=statementResult?.data??[];
  const totals:Report[]=reportResult?.data??[];
  const accounting:Accounting[]=accountingResult?.data??[];
  const transactions:Posting[]=txResult?.data??[];
  const csv=["id,course,group,kind,currency,minor_units,posted_at",...transactions.map(row=>[
    row.id,row.course,row.group_id,row.kind,row.currency,row.amount_minor,row.posted_at,
  ].join(","))].join("\n");
  const failed=[catalogResult,ordersResult,queueResult,statementResult,reportResult,txResult,accountingResult].some(result=>result?.error);
  return <main id="main-content" dir="rtl" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">الاشتراكات والمعاملات المالية</h1>
    {(failed||query.status==="failed")&&<p role="alert">تعذّر إكمال الطلب. تحقق من البيانات والصلاحيات.</p>}
    {query.status==="saved"&&<p role="status">تمت معالجة العملية. {query.record&&<bdi>{query.record}</bdi>}</p>}
    {customer&&<section className="soft-card space-y-3 p-4"><h2 className="font-bold">العروض المتاحة</h2>
      {!catalog?.offers.length&&<p>لا توجد عروض منشورة.</p>}
      {catalog?.offers.map(offer=><article key={offer.id} className="space-y-2 border-b py-3">
        <h3 className="font-semibold">{offer.title} · {offer.course_title}</h3>
        <p>{egpMinor(offer.price_minor)} · {offer.duration_days} يوم</p>
        <form action={runFinance} className="grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="operation" value="finance_place_order" /><input type="hidden" name="p_offer" value={offer.id} /><input type="hidden" name="p_request" value={randomUUID()} />
          <label className="grid gap-1">المتعلم<select className="field" name="p_student" required>{catalog.students.map(student=><option value={student.id} key={student.id}>{student.name}</option>)}</select></label>
          <label className="grid gap-1">كوبون اختياري<input className="field" name="p_code" /></label>
          <label className="grid gap-1">تجديد طلب سابق<select className="field" name="p_renewal"><option value="">طلب جديد</option>
            {orders.map(order=><option value={order.id} key={order.id}>{order.title} · {order.id}</option>)}</select></label>
          <button type="submit" className={button}>تسجيل الطلب</button>
        </form>
      </article>)}
    </section>}
    {customer&&<section className="soft-card space-y-3 p-4"><h2 className="font-bold">طلباتي واشتراكاتي</h2>
      {!orders.length&&<p>لا توجد طلبات مسجّلة.</p>}
      {orders.map(order=><article className="space-y-2 border-b py-3" key={order.id}>
        <h3 className="font-semibold">{order.title}</h3>
        <p>{status(order.subscription_state)} · الدفع {status(order.payment_state)}</p>
        <p>السعر {egpMinor(order.price_minor)} · الخصم {egpMinor(order.discount_minor)} · المطلوب {egpMinor(order.payable_minor)}</p>
        <bdi>{order.id}</bdi>{order.ends_at&&<p>انتهاء المدة <time dateTime={order.ends_at}>{order.ends_at}</time></p>}
        {order.subscription_state==="pending_payment"&&(order.payment_state==="none"||order.payment_state==="rejected")&&!!catalog?.methods.length&&
          <FilePayment order={order.id} payer={account.user.id} methods={catalog.methods} />}
      </article>)}
    </section>}
    {staff&&<section className="soft-card space-y-3 p-4"><h2 className="font-bold">طلبات الدفع في نطاق صلاحياتك</h2>
      {!claims.length&&<p>لا توجد طلبات في النطاق.</p>}
      {claims.map(claim=><article key={claim.claim} className="space-y-2 border-b py-3">
        <h3 className="font-semibold">{claim.title}</h3><p>{claim.method} · {status(claim.payment_state)} · {egpMinor(claim.payable_minor)}</p>
        <p>معرّف الطلب <bdi>{claim.order_id}</bdi></p><p>معرّف الدفع <bdi>{claim.claim}</bdi></p>
        {claim.reference_code&&<p>المرجع <bdi>{claim.reference_code}</bdi></p>}
        {claim.receipt_key&&<ReceiptDownload objectKey={claim.receipt_key} />}
      </article>)}
    </section>}
    {teacher&&<section className="soft-card space-y-3 p-4"><h2 className="font-bold">مستحقاتي وصرفي</h2>
      {!earnings.length&&<p>لا توجد مستحقات في هذا السجل.</p>}
      {earnings.map(earning=><p key={earning.id}>{earning.course_title} · {status(earning.status)} · {egpMinor(earning.amount_minor)}
        {earning.payout_minor!==null&&` · اعتماد الصرف ${egpMinor(earning.payout_minor)}`}</p>)}
    </section>}
    {report&&<section className="soft-card space-y-3 p-4"><h2 className="font-bold">تحصيلات نقدية ومستحقات حسب الفترة</h2>
      <p>سجل تشغيلي. تُعرض التحصيلات النقدية والإيرادات المعترف بها كلٌّ على حدة.</p>
      <form className="flex flex-wrap gap-2"><label>من<input type="date" name="from" className="field" defaultValue={from.slice(0,10)} /></label>
        <label>إلى (غير شامل)<input type="date" name="until" className="field" defaultValue={until.slice(0,10)} /></label><button className="text-primary underline">تطبيق الفترة</button></form>
      {!totals.length&&<p>لا توجد قيود في الفترة المحددة.</p>}
      {totals.map(total=><article className="border-b py-3" key={`${total.course}:${total.group_id}`}><bdi>{total.course}{total.group_id&&` · ${total.group_id}`}</bdi>
        <p>التحصيل {egpMinor(total.collections)} · الخصم {egpMinor(total.discounts)} · الاسترداد {egpMinor(total.refunds)} · الصافي {egpMinor(total.net_collections)}</p>
        <p>المستحقات {egpMinor(total.teacher_liabilities)} · الصرف {egpMinor(total.payouts)} · المصروفات {egpMinor(total.expenses)}</p>
      </article>)}
      {accounting.map(item=><article className="border-b py-3" key={`recognition:${item.course}:${item.group_id}`}>
        <bdi>{item.course}{item.group_id&&` · ${item.group_id}`}</bdi>
        <p>الإيراد المعترف به {egpMinor(item.recognized_minor)} · الطلبات غير المحصّلة {egpMinor(item.outstanding_payables_minor)}</p>
      </article>)}
      {!!transactions.length&&<a download="liveschool-finance.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} className="text-primary underline">تنزيل القيود CSV</a>}
    </section>}
    <section className="soft-card space-y-2 p-4"><h2 className="font-bold">العمليات</h2>
      {financialOperations.filter(operation=>operation.roles.some(role=>roles.includes(role))&&operation.name!=="finance_place_order").map(operation=><details key={operation.name} className="border-b py-2">
        <summary className="min-h-11 cursor-pointer font-semibold">{operation.label}</summary>
        <form action={runFinance} className="grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="operation" value={operation.name} />
          {operation.fields.map(field=>field.key==="p_request"?<input key={field.key} type="hidden" name={field.key} value={randomUUID()} />:
            <label className="grid gap-1" key={field.key}>{field.label}
              {field.kind==="boolean"?<select name={field.key} className="field"><option value="no">لا</option><option value="yes">نعم</option></select>:
                <input name={field.key} className="field" type={field.kind==="number"?"number":"text"} required={!field.optional}
                  placeholder={field.kind==="date"?"2026-12-01T12:00:00+02:00":undefined} />}
            </label>)}
          <button className={button}>تأكيد العملية</button>
        </form>
      </details>)}
    </section>
  </main>;
}

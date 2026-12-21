import { randomUUID } from "node:crypto";
import { sessionClient } from "@/lib/supabase/server";
import { FinanceOperationForm } from "./operation-form";
import { egpMinor } from "./money";

type Refund = {
  id: string; amount: string; reason: string | null; response: string | null;
  state: "pending" | "approved" | "settled" | "rejected"; review: boolean; settle: boolean;
};
type Line = {
  claim: string; order_id: string; booking: string | null; title: string;
  recipient?:string|null; payer: boolean; remaining: string; items: Refund[];
};
const labels = { pending: "قيد المراجعة", approved: "معتمد بانتظار التنفيذ", settled: "تم التنفيذ", rejected: "مرفوض" };

function Decision({ item, operation, label }: { item: Refund; operation: string; label: string }) {
  return <FinanceOperationForm>
    <input type="hidden" name="operation" value={operation} />
    <input type="hidden" name="p_refund" value={item.id} />
    {item.settle && <label>مرجع التحويل المنفذ خارج المنصة
      <input required className="field" name="p_reference" minLength={2} maxLength={100} />
    </label>}
    <label>سبب القرار<input required className="field" name="p_reason" maxLength={500} /></label>
    <button className="min-h-11 rounded-lg border px-3">{label}</button>
  </FinanceOperationForm>;
}

export async function RefundPanel({ staff = false }: { staff?: boolean }) {
  const db = await sessionClient();
  if (!db) return null;
  const { data, error } = await db.rpc("refund_items");
  if (error) return <p role="alert">تعذر تحميل طلبات الاسترداد.</p>;
  const lines = Array.isArray(data) ? (data as Line[]).filter(line => staff ? !line.payer : line.payer) : [];
  if (!lines.length) return null;
  return <section className="soft-card min-w-0 space-y-4 p-4">
    <h2 className="font-bold">الاسترداد حسب بند الحجز</h2>
    {lines.map(line => <details key={line.claim} className="space-y-3 break-words">
      <summary className="cursor-pointer py-3">{line.title} · المتاح للطلب {egpMinor(line.remaining)}</summary>
      <p>رقم الطلب <bdi className="break-all">{line.order_id}</bdi></p>
      {staff&&line.recipient&&<p>حساب الدافع المستحق للاسترداد <bdi>{line.recipient}</bdi></p>}
      {line.booking && <p>الحجز <bdi className="break-all">{line.booking}</bdi></p>}
      {line.items.map(item => <article key={item.id} className="space-y-2 border-t py-3">
        <p>{egpMinor(item.amount)} · {labels[item.state]}</p>
        {item.reason && <p>{item.reason}</p>}
        {item.response && <p>سبب الرفض · {item.response}</p>}
        {staff && item.review && <>
          <Decision item={item} operation="finance_approve_refund" label="اعتماد الاسترداد" />
          <Decision item={item} operation="reject_refund" label="رفض الطلب" />
        </>}
        {staff && item.settle && <Decision item={item} operation="finance_settle_refund" label="تسجيل استرداد منفّذ" />}
      </article>)}
      {!staff && Number(line.remaining)>0 && <FinanceOperationForm>
        <input type="hidden" name="operation" value="finance_request_refund" />
        <input type="hidden" name="p_claim" value={line.claim} />
        <input type="hidden" name="p_request" value={randomUUID()} />
        <label>المبلغ بالقروش<input className="field" type="number" min="1" max={line.remaining} name="p_minor" required /></label>
        <label>سبب الطلب<input className="field" name="p_reason" required maxLength={500} /></label>
        <button className="min-h-11 rounded-lg border">إرسال طلب الاسترداد للمراجعة</button>
      </FinanceOperationForm>}
    </details>)}
  </section>;
}

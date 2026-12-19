import { getAccount, sessionClient } from "@/lib/supabase/server";
import { TransferForm } from "./transfer-form";
import { egpMinor } from "./money";

type Entry = {
  payout: string; title: string; gross: string; fee: string | null; net: string | null;
  bearer: "platform" | "teacher" | null; channel: "bank" | "wallet" | "instapay" | null;
  suffix: string | null; state: "approved" | "paid" | "unknown" | "destination"; canRecord: boolean;
  settled: string | null;
};
const labels = {
  approved: "معتمد ولم يُؤكّد الصرف", paid: "تم تأكيد الصرف",
  unknown: "قيد المصالحة · لا تكرر التحويل", destination: "تحتاج وسيلة الصرف إلى مراجعة",
};
const methods = { bank: "تحويل بنكي", instapay: "InstaPay", wallet: "محفظة إلكترونية" };

export async function TransferStatement({ admin = false }: { admin?: boolean }) {
  if (!(await getAccount())?.roles.includes(admin ? "admin" : "teacher")) return null;
  const result = await (await sessionClient())?.rpc("transfer_statement", { p_admin: admin });
  if (!Array.isArray(result?.data) || result.error) return <p role="alert">تعذر تحميل تفاصيل الصرف.</p>;
  return <section className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">تفاصيل الصرف والرسوم</h2>
    {!result.data.length && <p>{admin ? "لا تظهر عمليات دون تفويض مالي وتحقق إضافي." : "لا توجد عمليات صرف مسجلة."}</p>}
    {result.data.map((row: Entry) => <article key={row.payout} className="grid gap-2 border-t pt-3">
      <h3>{row.title} · {labels[row.state]}</h3>
      <bdi className="break-all">{row.payout}</bdi>
      <p>إجمالي المستحق <bdi>{egpMinor(row.gross)}</bdi></p>
      {row.channel && <p>{methods[row.channel]} · <bdi>••••{row.suffix}</bdi></p>}
      {row.fee !== null && row.net !== null && <p>
        الرسوم <bdi>{egpMinor(row.fee)}</bdi> على {row.bearer === "platform" ? "المنصة" : "المدرس"}
        {" · "}صافي المدرس <bdi>{egpMinor(row.net)}</bdi>
      </p>}
      {row.settled && <time dateTime={row.settled}>{new Date(row.settled).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time>}
      {admin && row.canRecord && <TransferForm payout={row.payout} unresolved={row.state === "unknown"} />}
    </article>)}
  </section>;
}

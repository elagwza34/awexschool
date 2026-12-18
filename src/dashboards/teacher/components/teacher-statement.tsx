import { getAccount, sessionClient } from "@/lib/supabase/server";
import { egpMinor } from "@/features/finance/money";
import { earningState, statementMonth, statementTotals, type Entry } from "@/features/finance/teacher-statement";

const labels = { pending: "قيد الاعتماد", available: "معتمد ومتاح", reserved: "محجوز للصرف", paid: "تم صرفه" };
const date = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium" });

export async function TeacherStatement() {
  const account = await getAccount();
  if (!account?.roles.includes("teacher")) return null;
  const result = await (await sessionClient())?.rpc("teacher_earning_entries");
  const rows: Entry[] | null = !result?.error && Array.isArray(result?.data) ? result.data : null;
  const totals = rows && statementTotals(rows);
  const month = rows && totals && statementMonth(rows,new Date());
  return <section className="space-y-3">
    <h2 className="font-bold">كشف اتفاقيات التدريس</h2>
    {!totals || !rows ? <p role="status">كشف الاتفاقيات غير متاح حاليًا.</p> : !rows.length ? <p>لا توجد قيود في كشف الاتفاقيات.</p> : <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(labels) as Array<keyof typeof labels>).map(key => <div className="soft-card p-3" key={key}>
          <p>{labels[key]}</p><bdi className="break-all font-bold">{egpMinor(totals[key])}</bdi>
        </div>)}
      </div>
      {month && <section className="soft-card space-y-2 p-4">
        <h3 className="font-bold">حركة الشهر الحالي بتوقيت القاهرة</h3>
        <p>اعتُمد خلال الشهر · <bdi>{egpMinor(month.approved)}</bdi></p>
        <p>تعديلات الاسترداد · <bdi>{egpMinor(month.adjustments)}</bdi></p>
        <p>صُرف خلال الشهر · <bdi>{egpMinor(month.paid)}</bdi></p>
      </section>}
      <details className="soft-card p-4">
        <summary className="cursor-pointer py-2">تفاصيل الاعتماد والحجز والصرف</summary>
        {rows.map(entry => <article className="space-y-1 border-t py-3 text-sm" key={entry.id}>
          <h3 className="font-bold">{[entry.course,entry.group,entry.session].filter(Boolean).join(" · ")}</h3>
          <p>{labels[earningState(entry)]} · <bdi>{egpMinor(entry.amount)}</bdi></p>
          {entry.approved && <p>اعتماد {date.format(new Date(entry.approved))}</p>}
          {entry.adjustments?.map((adjustment,i)=><p key={i}>تعديل استرداد {date.format(new Date(adjustment.at))} · من <bdi>{egpMinor(adjustment.before)}</bdi> إلى <bdi>{egpMinor(adjustment.after)}</bdi></p>)}
          {entry.reserved && <p>حجز {date.format(new Date(entry.reserved))}</p>}
          {entry.paid && <p>صرف {date.format(new Date(entry.paid))} · <bdi>{egpMinor(entry.payout!)}</bdi></p>}
        </article>)}
      </details>
      <a className="inline-flex min-h-11 items-center text-primary underline" href="/teacher/finance/export" download>تنزيل كشف الاتفاقيات CSV</a>
    </>}
    <h2 className="font-bold">سجل الحصص</h2>
    <p className="text-sm">قد تظهر الحصة نفسها في الكشفين. لا تجمع المبالغ مرتين.</p>
  </section>;
}

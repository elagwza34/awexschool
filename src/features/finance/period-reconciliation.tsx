"use client";

import { useActionState, useState } from "react";
import { reviewPeriod, type PeriodReview } from "./actions";

const fields = { course: "معرّف المقرر", start: "البداية", end: "النهاية غير شاملة" };
const labels = {
  count: "عدد القيود", collections: "التحصيل", refunds: "المبالغ المستردة", payouts: "الصرف",
  expenses: "المصروفات", recognized: "الإيراد المعترف به", opening_due: "مستحقات أول الفترة", closing_due: "مستحقات آخر الفترة",
};

export function PeriodReconciliation() {
  const [input, setInput] = useState({ course: "", start: "", end: "" });
  const [review, submit, pending] = useActionState<PeriodReview, FormData>(reviewPeriod, input);
  const current = review.course === input.course && review.start === input.start && review.end === input.end;
  return <details className="soft-card p-4">
    <summary className="min-h-11 cursor-pointer font-bold">مطابقة وإغلاق فترة مالية</summary>
    <form action={submit} className="grid gap-3">
      <p>التوقيت بتوقيت القاهرة. المبالغ بالقروش المصرية. الإغلاق يمنع تسجيل قيود بأثر رجعي.</p>
      {Object.entries(fields).map(([key, label]) => <label key={key}>{label}
        <input name={key} type={key === "course" ? "text" : "datetime-local"} dir="ltr" className="field"
          value={input[key as keyof typeof input]} required onChange={event => setInput({ ...input, [key]: event.target.value })} />
      </label>)}
      <button className="min-h-11 rounded-xl border" disabled={pending} name="action" value="preview" formNoValidate>عرض القيود المجمعة</button>
      {current && review.error && <p role="alert">{review.error}</p>}
      {current && review.summary && <>
        <dl>{Object.entries(labels).map(([key, label]) => <div key={key} className="flex justify-between gap-2 border-b py-2">
          <dt>{label}</dt><dd dir="ltr">{String(review.summary?.[key] ?? "—")}</dd>
        </div>)}</dl>
        {review.closed ? <p role="status">الفترة مغلقة.</p> : <>
          <label>مرجع المطابقة وسبب الإغلاق<input className="field" required name="reason" /></label>
          <label><input type="checkbox" required name="confirm" /> طابقت القيود مع مستندات التحصيل والصرف وراجعت الفروق.</label>
          <button className="min-h-11 rounded-xl border font-bold" disabled={pending} name="action" value="close">تأكيد إغلاق الفترة</button>
        </>}
      </>}
    </form>
  </details>;
}

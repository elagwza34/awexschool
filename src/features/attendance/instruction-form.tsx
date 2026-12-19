"use client";

import { useActionState, useState } from "react";
import { documentInstruction } from "./instruction-action";

export function InstructionForm({ session }: { session: string }) {
  const [message, action, busy] = useActionState(documentInstruction, "");
  const [count, setCount] = useState(0);
  return <details>
    <summary>توثيق زمن التدريس والأعطال العامة</summary>
    <form action={action} className="grid gap-3 py-3">
      <p>أدخل الدقائق من موعد بداية الحصة. اترك النهاية فارغة لاستخدام نهاية الحصة. يُحفظ التوثيق مرة واحدة قبل اعتماد الحضور.</p>
      <input name="session" type="hidden" value={session} />
      <label>بداية التدريس<input name="start" type="number" min="0" required defaultValue={0} className="field" /></label>
      <label>نهاية التدريس<input name="end" type="number" min="1" className="field" /></label>
      {Array.from({ length: count }, (_, i) => <fieldset key={i}>
        <legend>عطل عام {i+1}</legend>
        <label>من الدقيقة<input name="from" type="number" min="0" required className="field" /></label>
        <label>إلى الدقيقة<input name="until" type="number" min="1" required className="field" /></label>
      </fieldset>)}
      <button type="button" onClick={() => setCount(count+1)}>إضافة فترة عطل</button>
      {count > 0 && <button type="button" onClick={() => setCount(count-1)}>إزالة الفترة الأخيرة</button>}
      <label>سبب التوثيق<textarea name="reason" required maxLength={500} className="field" /></label>
      <button disabled={busy}>تأكيد زمن التدريس</button>
      <p role="status">{message}</p>
    </form>
  </details>;
}

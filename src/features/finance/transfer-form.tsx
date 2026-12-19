"use client";

import { useActionState, useState } from "react";
import { recordTransfer } from "./actions";

export function TransferForm({ payout, unresolved }: { payout: string; unresolved: boolean }) {
  const [phase, selectPhase] = useState("");
  const [state, action, pending] = useActionState(recordTransfer, "");
  return <form action={action}>
    <fieldset disabled={pending} className="grid gap-2">
      <legend>تسجيل نتيجة تحويل خارجي فقط</legend>
      <input type="hidden" name="payout" value={payout}/>
      <label>النتيجة<select name="phase" value={phase} onChange={event=>selectPhase(event.target.value)} required className="field">
        <option value="" disabled>اختر بعد المطابقة</option>
        {!unresolved && <option value="unknown">النتيجة غير مؤكدة</option>}
        <option value="confirmed">تأكد وصول المبلغ كاملًا</option>
      </select></label>
      {phase === "confirmed" && <>
        <label>الرسوم الفعلية بالقروش<input name="fee" type="number" min="0" required className="field"/></label>
        <label>طرف تحمّل الرسوم وفق المستند<select name="bearer" defaultValue="" required className="field">
          <option value="" disabled>اختر الطرف</option>
          <option value="platform">المنصة</option><option value="teacher">المدرس حسب الاتفاقية المقبولة</option>
        </select></label>
        <label>صافي المبلغ الذي استلمه المدرس بالقروش<input name="net" type="number" min="1" required className="field"/></label>
      </>}
      <label>مرجع التحويل<input name="reference" className="field" required minLength={2} maxLength={100}/></label>
      <label>مرجع الإثبات وسند تحمّل الرسوم دون بيانات الحساب<textarea name="reason" className="field" required maxLength={500}/></label>
      <button className="min-h-11 underline">تسجيل النتيجة</button>
    </fieldset>
    {state && <p role="status">{state}</p>}
  </form>;
}

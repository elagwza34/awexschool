"use client";

import {useActionState} from "react";

type Option={id:string;teacher:string;label:string};
export function RemedialFee({options,issue}:{options:Option[];issue:(previous:string,data:FormData)=>Promise<string>}) {
  const [result,action,busy]=useActionState(issue,"");
  return <form action={action} className="grid gap-3 border-b pb-4">
    <h3 className="font-bold">اتفاقية أجر حصة تقوية</h3>
    <label>الفصل والمدرس والمقرر المحاسبي<select className="field" name="scope" required>
      <option value="">اختر الفصل</option>
      {options.map(o=><option key={o.id} value={o.id+":"+o.teacher}>{o.label}</option>)}
    </select></label>
    <label>أجر الحصة بالقروش<input className="field" name="minor" inputMode="numeric" pattern="[1-9][0-9]*" required /></label>
    <label>بداية السريان بتوقيت القاهرة<input className="field" name="start" type="datetime-local" required /></label>
    <label>نهاية السريان بتوقيت القاهرة (اختياري)<input className="field" name="end" type="datetime-local" /></label>
    <label>سبب الإصدار<input className="field" name="reason" required maxLength={500}/></label>
    <button disabled={busy} className="min-h-11 rounded-lg border">إرسال للمدرس للموافقة</button>
    {result && <p role="status">{result}</p>}
  </form>;
}

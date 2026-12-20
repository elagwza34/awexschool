"use client";

import {useActionState} from "react";
import {submitReview} from "./review-actions";

export function ReviewForm({id,mode,ordinals,maximum}:{id:string;mode:"grade"|"retry"|"teacher"|"admin"|"escalate";ordinals?:number[];maximum?:number}){
 const [result,submit,busy]=useActionState(submitReview,"");
 const request=mode==="grade"||mode==="retry";
 const label={grade:"اعتراض على النتيجة",retry:"طلب محاولة تعويضية لعطل موثق",teacher:"مراجعة المدرس",admin:"القرار الإداري",escalate:"تصعيد للإدارة"}[mode];
 return <details className="my-2">
   <summary className="cursor-pointer py-2 font-semibold">{label}</summary>
   <form action={submit} className="grid gap-2">
    <input type="hidden" name="id" value={id}/>
    {mode==="grade"?<label>السؤال<select name="ordinal" required className="field">
     {ordinals?.map(n=><option key={n} value={n}>{n}</option>)}
    </select></label>:<input type="hidden" name="ordinal" value="0"/>}
    {mode==="retry"&&<p>يتطلب موافقة الإدارة خلال فترة الامتحان. لا يُعاد فتح امتحان منتهٍ.</p>}
    {maximum!=null&&<label>الدرجة المقترحة عند الموافقة من {maximum}<input type="number" min="0" step=".01" max={maximum} name="points" className="field"/></label>}
    {mode!=="escalate"&&<label>السبب والتفاصيل<textarea name="reason" minLength={3} maxLength={500} className="field" required/></label>}
    {request||mode==="escalate"?<button name="action" value={request?"request":"escalate"} className="min-h-11 underline" disabled={busy}>إرسال</button>:
      <div className="flex gap-5">
       <button name="action" value={mode==="admin"?"accept":"endorse"} disabled={busy} className="min-h-11 underline">{mode==="admin"?"اعتماد وتنفيذ":"توصية بالموافقة"}</button>
       <button name="action" value={mode==="admin"?"reject":"decline"} disabled={busy} className="min-h-11 underline">رفض</button>
      </div>}
    <p role="status">{result==="saved"?"تم الحفظ":result==="failed"?"تعذر التنفيذ. تحقق من الصلاحية والدرجة ووجود طلب سابق وموعد الإغلاق.":""}</p>
   </form>
 </details>;
}

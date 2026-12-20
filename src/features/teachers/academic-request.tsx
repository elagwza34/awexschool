"use client";

import {useActionState} from "react";
import {saveOperation} from "./operation-actions";

const marks:Record<string,string>={present:"حاضر",late:"متأخر",absent:"غائب"};
const choices:Record<string,string>={saved:"محفوظ",declined:"مرفوض",interested:"مهتم بالحجز"};

export function AcademicRequest({mode,id,target,current}:{mode:"transfer"|"mark"|"review"|"escalate"|"choice";id:string;target?:string;current?:string}){
 const [result,submit,pending]=useActionState(saveOperation,"");
 const label={transfer:"طلب النقل",mark:"اعتراض على الحضور",review:"مراجعة الاعتراض",escalate:"تصعيد للإدارة",choice:"رد على الترشيح"}[mode];
 return <details className="my-2">
  <summary className="cursor-pointer py-2 font-semibold">{label}</summary>
  <form className="grid gap-2" action={submit}>
   <input type="hidden" name="academic" value={mode}/>
   <input type="hidden" name="id" value={id}/>
   {target&&<input type="hidden" name="target" value={target}/>}
   {mode==="mark"&&<label>التسجيل الصحيح<select name="change" className="field" required>
    {Object.entries(marks).filter(([key])=>key!==current).map(([key,v])=><option key={key} value={key}>{v}</option>)}
   </select></label>}
   {mode==="review"&&<label>القرار<select className="field" name="change" required defaultValue="">
    <option value="" disabled>اختر القرار</option><option value="correct">تطبيق التصحيح المطلوب</option><option value="reject">رفض التصحيح</option>
   </select></label>}
   {mode==="choice"&&<label>اختيارك لا ينشئ حجزًا أو رسومًا<select className="field" name="change" required defaultValue={current||""}>
    <option value="" disabled>اختر الرد</option>{Object.entries(choices).map(([key,v])=><option key={key} value={key}>{v}</option>)}
   </select></label>}
   {!["choice","escalate"].includes(mode)&&<label>السبب والتفاصيل<textarea className="field" required maxLength={500} name="body"/></label>}
   <button disabled={pending} className="min-h-11 underline">{pending?"جارٍ الحفظ…":"تأكيد"}</button>
   <p role="status">{result==="saved"?"تم الحفظ":result==="failed"?"تعذر التنفيذ. حدّث البيانات وتحقق من الأهلية.":""}</p>
  </form>
 </details>;
}

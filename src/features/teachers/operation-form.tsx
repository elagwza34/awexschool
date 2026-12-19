"use client";

import { useActionState, useRef } from "react";
import { saveOperation } from "./operation-actions";
import type { FollowupRules } from "./followup";

import { operationLabels } from "./operation-labels";
type Props={resource?:string;student?:string;id?:string;kind?:keyof typeof operationLabels;policy?:FollowupRules;recommendation?:boolean};
export function OperationForm({resource,student,id,kind,policy,recommendation}:Props){
  const token=useRef("");
  const [state,submit,pending]=useActionState(async(prev:string,form:FormData)=>{
    token.current ||= crypto.randomUUID();
    form.set("token",token.current);
    const result=await saveOperation(prev,form);
    if(result==="saved") token.current="";
    return result;
  },"");
  const label=policy?"مؤشرات المتابعة":id?"مراجعة الطلب":kind?operationLabels[kind]:"ملاحظة أو تقرير أو ترشيح";
  return <details className="my-2">
    <summary className="cursor-pointer py-2 font-semibold">{label}</summary>
    <form className="grid gap-2 py-2" action={submit}
      onSubmit={event=>{
        if(kind==="termination"&&!id&&!window.confirm("إرسال طلب إنهاء التعاون إلى الإدارة للمراجعة؟")) event.preventDefault();
      }} onChange={()=>{token.current="";}}>
      {policy?<><input type="hidden" name="policy" value="1"/>
        <p>اقترح المتابعة عند انخفاض النسبة عن الحد. اترك الحقل فارغًا لتعطيله. لا تنتج التوصية تسجيلًا تلقائيًا.</p>
        {(["attendance","homework","exam"] as const).map((name,i)=><label key={name}>{["الحضور","تسليم الواجبات","نتيجة كل اختبار منشور"][i]} ٪
          <input className="field" name={name} type="number" min={0} max={100} defaultValue={policy[name]??""}/>
        </label>)}</>:<>
        {recommendation?<><input type="hidden" name="recommendation" value="yes"/><input type="hidden" name="id" value={id}/></>:id?<><input type="hidden" name="id" value={id}/>
          <label>القرار<select className="field" name="decision" required defaultValue="">
            <option value="" disabled>اختر القرار</option><option value="accept">اعتماد</option><option value="reject">رفض</option>
          </select></label></>:<>
          <input type="hidden" name="resource" value={resource}/>
          <input type="hidden" name="student" value={student??""}/>
          {kind?<input type="hidden" name="kind" value={kind}/>:<label>نطاق النشر<select className="field" name="kind" required defaultValue="internal">
            {(["internal","shared","report","recommend"] as const).map(k=><option key={k} value={k}>{operationLabels[k]}</option>)}
          </select></label>}
        </>}
        <label>{recommendation?"توصية المدرس وأسبابها":id?"الرد وسبب القرار":"التفاصيل"}<textarea name="body" className="field" maxLength={id?500:1000} required/></label>
      </>}
      <button disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-white">{pending?"جارٍ الحفظ…":"حفظ"}</button>
      {state==="saved"&&<p role="status">تم الحفظ.</p>}
      {state==="failed"&&<p role="alert">تعذر الحفظ. راجع الصلاحيات والطلبات المعلقة والالتزامات القائمة.</p>}
    </form>
  </details>;
}

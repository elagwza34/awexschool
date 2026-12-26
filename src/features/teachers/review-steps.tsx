"use client";
import {useState,useTransition,type ReactNode} from "react";
import {saveReviewStep} from "./save-review-step";

export type ReviewEvent={application:string;step:number;event_id:number;reviewer:string;reviewer_name:string|null;recorded_at:string;decision:string;note:string};
const titles=["البيانات الشخصية","البيانات الأكاديمية","المستندات والمؤهلات","اتفاقية التعاون والمقابل المالي","الاعتماد النهائي وتفعيل الحساب"];
const decisions:Record<string,string>={reviewing:"قيد المراجعة",approved:"معتمد",information:"مطلوب استكمال",accepted:"قبول مبدئي",rejected:"رفض الطلب"};
const btn="rounded-lg border bg-white px-3 py-2 text-xs font-bold disabled:opacity-50 hover:border-primary";
export function ReviewSteps({id,events,panels,pending,closed,canRequest,agreement,history}:{
 id:string;events:ReviewEvent[];panels:ReactNode[];pending:boolean;closed:boolean;canRequest:boolean;agreement:boolean;history:ReactNode;
}){
 const [step,go]=useState(()=>events.find(e=>e.step>0&&e.decision!=="approved")?.step??1);
 const [notes,setNotes]=useState<Record<number,string>>({});
 const [busy,start]=useTransition();
 const [message,setMessage]=useState("");
 const current=(index:number)=>events.find(e=>e.step===index);
 function navigate(n:number){go(n);setMessage("")}
 function save(decision:string){
  if(busy)return;
  const number=["accepted","rejected"].includes(decision)?0:step;
  const note=(notes[step]??"").trim();
  if(!note&&["information","rejected"].includes(decision)){setMessage("اكتب سبب القرار أو البيانات المطلوبة أولًا.");return}
  if(decision!=="reviewing"&&!confirm(decision==="information"?"إرسال هذه الملاحظة للمتقدم؟":decision==="approved"?"اعتماد مراجعة الخطوة فقط؟":decisions[decision]+"؟"))return;
  start(async()=>{
   const ok=await saveReviewStep(id,number,decision,note,current(number)?.event_id??0).catch(()=>false);
   if(ok)setNotes({...notes,[step]:""});
   setMessage(ok?"تم تسجيل القرار.":"تعذر تسجيل القرار. راجع حالة الطلب وآخر قرار قبل المحاولة.");
  });
 }
 return <div className="grid min-w-0 gap-4">
  <nav className="grid grid-cols-2 gap-1 md:grid-cols-5" aria-label="خطوات المراجعة">
   {titles.map((title,i)=><button key={title} disabled={busy} aria-current={step===i+1?"step":undefined} onClick={()=>navigate(i+1)}
    className="rounded-lg border p-2 text-start text-xs font-bold aria-[current=step]:border-primary aria-[current=step]:bg-emerald-50">
    {i+1}. {title}<span className="mt-1 block font-normal text-primary">{decisions[current(i+1)?.decision??""]??"بانتظار المراجعة"}</span></button>)}
  </nav>
  {panels.map((panel,i)=><div key={i} hidden={step!==i+1} className="min-w-0 space-y-2 break-words">{panel}</div>)}
  {!closed&&<fieldset disabled={busy} className="grid min-w-0 gap-2">
   <label>ملاحظات المراجعة أو سبب القرار
    <textarea className="field" rows={2} maxLength={1500} value={notes[step]??""} onChange={e=>setNotes({...notes,[step]:e.target.value})}/>
   </label>
   <p className="text-xs text-muted-foreground">تظهر الملاحظة للمتقدم عند طلب الاستكمال فقط. اعتماد الخطوة لا يفعّل الحساب.</p>
   <div className="flex flex-wrap gap-2">
    <button className={btn} onClick={()=>save("reviewing")}>حفظ المراجعة</button>
    {canRequest&&<button className={btn} onClick={()=>save("information")}>طلب معلومات إضافية</button>}
    <button className={btn+" text-primary"} disabled={current(step)?.decision==="approved"||(step>=4&&!agreement)} onClick={()=>save("approved")}>اعتماد الخطوة</button>
    {pending&&<><button className={btn+" text-primary"} onClick={()=>save("accepted")}>قبول مبدئي</button>
    <button className={btn+" text-destructive"} onClick={()=>save("rejected")}>رفض الطلب</button></>}
   </div>
  </fieldset>}
  <p role="status">{busy?"جارٍ الحفظ…":message}</p>
  <div className="flex justify-between"><button className={btn} disabled={busy||step===1} onClick={()=>navigate(step-1)}>السابق</button>
    <button className={btn} disabled={busy||step===5} onClick={()=>navigate(step+1)}>التالي</button></div>
  <details className="rounded-lg border p-3">
   <summary className="cursor-pointer font-bold">سجل المراجعة والقرارات</summary>
   <ol className="divide-y">{events.map(e=><li key={e.event_id} className="py-2">
    <strong>{titles[e.step-1]??"الطلب"} · {decisions[e.decision]}</strong>
    <p>{e.reviewer_name||e.reviewer} · {new Date(e.recorded_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>
    <p className="whitespace-pre-wrap">{e.note}</p></li>)}</ol>{history}
  </details>
 </div>
}

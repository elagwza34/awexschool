"use client";

import {useActionState,useState} from "react";
import {StatementExport} from "@/shared/components/statement-export";
import {FilePayment} from "./payment-form";
import {egpMinor} from "./money";
import {publishSubjectPlan} from "./subject-plan-action";

type Line={id:string;title:string;amount:string;payment:string};
export type Plan={booking:string;lines:Line[];schedule:{id:string;amount:string;due:string;seq?:number;opens?:boolean;payment?:string}[];grace:number;expires:string};
const cairo=(v:string)=>new Date(v).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});

export function PublishPlan({plan}:{plan:Plan}){
 const [staged,setStaged]=useState(plan.lines.length===1);
 const [feedback,action,pending]=useActionState(publishSubjectPlan,"");
 return <form action={action} className="soft-card grid gap-3 p-4">
   <h3 className="font-bold">جدولة أقساط المواد</h3>
   <bdi className="break-all">{plan.booking}</bdi>
   <input type="hidden" name="booking" value={plan.booking}/>
   <label><input type="checkbox" name="staged" checked={staged} onChange={e=>setStaged(e.target.checked)}/> تقسيم ثمن المادة على دفعات</label>
   {staged?<><p>القيم بالقروش. حدّد أول قسط يتيح كل مادة. يلزم بلوغ حد كل المواد قبل انتهاء الحجز ثم اعتماد الإدارة. يتوقف الوصول عند تأخر السداد بعد مهلة السماح.</p>{plan.lines.map(line=><SplitLine key={line.id} line={line}/>)}</>:<>
   <p>أول موعد هو الدفعة المقدمة. اختر مواعيد مختلفة بتوقيت القاهرة. آخر موعد مع السماح لا يتجاوز {cairo(plan.expires)}. التفعيل بعد سداد الجميع والموافقة.</p>
   {plan.lines.map(line=><label key={line.id}>{line.title} · {egpMinor(line.amount)}
     <input type="hidden" name="item" value={line.id}/>
     <input className="field" type="datetime-local" name={"due-"+line.id} required/>
   </label>)}
   </>}
   <label>مهلة السماح بالدقائق<input type="number" name="grace" required min="0" className="field"/></label>
   <button disabled={pending} className="min-h-11 underline">نشر خطة الأقساط للحجز</button>
   <p role="status">{feedback}</p>
 </form>;
}

export function SubjectPlan({plan,payer,methods}:{plan:Plan;payer:string;methods:Parameters<typeof FilePayment>[0]["methods"]}){
 if(plan.schedule[0]?.seq)return <StagePayments plan={plan} methods={methods} payer={payer}/>;
 const next=plan.schedule.findIndex(s=>plan.lines.find(l=>l.id===s.id)?.payment!=="confirmed");
 return <section className="soft-card space-y-3 p-4">
   <h3 className="font-bold">السداد على أقساط حسب المادة</h3>
   <p>تبدأ الدراسة بعد تأكيد كل الأقساط واعتماد الحجز. الدفع الكامل متاح قبل بدء التقسيط فقط.</p>
   <p>المواعيد بتوقيت القاهرة. السماح {plan.grace} دقيقة.</p>
   {plan.schedule.map((s,i)=>{
     const item=plan.lines.find(l=>l.id===s.id);
     if(!item)return null;
     const due=Date.parse(s.due);
     const paid=item.payment==="confirmed";
     const pending=item.payment!=="none"&&!paid;
     return <article key={item.id} className="space-y-2 border-t py-3">
       <h4>{i===0?"الدفعة المقدمة":"القسط "+(i+1)} · {item.title} · {egpMinor(s.amount)}</h4>
       <p>{cairo(s.due)} · {paid?"مؤكد":pending?"قيد المراجعة":i===next?"مستحق":"بانتظار الدفعة السابقة"}</p>
       {paid&&<StatementExport title="تأكيد سداد المادة" columns={["الطلب","المادة","المبلغ","الحالة"]} rows={[[item.id,item.title,egpMinor(s.amount),"مؤكد"]]}/>}
       {i===next&&!pending&&(due+plan.grace*60000<=Number(new Date())?
         <p>انتهت مهلة القسط. تواصل مع الدعم للمراجعة قبل الدفع.</p>:
         <FilePayment installment order={item.id} payer={payer} methods={methods}/>)}
     </article>;
   })}
 </section>;
}

function SplitLine({line}:{line:Line}){
 const [count,setCount]=useState(2);
 return <fieldset className="grid gap-2">
   <legend>{line.title} · {egpMinor(line.amount)}</legend>
   {Array.from({length:count},(_,i)=><div key={i} className="grid gap-2 md:grid-cols-3">
     <input type="hidden" name="item" value={line.id}/>
     <label>{i?"القسط "+(i+1):"المقدم"} بالقروش<input className="field" name="amount" required pattern="[1-9][0-9]*" inputMode="numeric"/></label>
     <label>الموعد بتوقيت القاهرة<input className="field" type="datetime-local" name="date" required/></label>
     <label>الحق بعد السداد<select className="field" name="opens" required defaultValue="">
       <option value="" disabled>اختر</option><option value="no">انتظار الدفعة التالية</option>
       <option value="yes">مؤهل حتى الاستحقاق التالي</option>
     </select></label>
   </div>)}
   <button type="button" onClick={()=>setCount(c=>c+1)}>إضافة قسط</button>
   {count>1&&<button type="button" onClick={()=>setCount(c=>c-1)}>إزالة آخر قسط</button>}
 </fieldset>;
}

function StagePayments({plan,payer,methods}:Parameters<typeof SubjectPlan>[0]){
 return <section className="soft-card space-y-4 p-4">
   <h3 className="font-bold">أقساط الحجز</h3>
   <p>تبدأ الدراسة بعد بلوغ حد التفعيل لكل المواد وموافقة الإدارة. السماح {plan.grace} دقيقة. المواعيد بتوقيت القاهرة.</p>
   {plan.lines.map(item=>{
     const steps=plan.schedule.filter(s=>s.id===item.id);
     const next=steps.find(s=>s.payment!=="confirmed");
     return <section key={item.id} className="space-y-3 border-t pt-3">
       <h4 className="font-bold">{item.title} · {egpMinor(item.amount)}</h4>
       {steps.map(s=><article key={s.seq} className="space-y-2">
         <p>{s.seq===1?"الدفعة المقدمة":"القسط "+s.seq} · {egpMinor(s.amount)} · {cairo(s.due)}</p>
         <p>{s.opens?"يؤهل للدراسة بعد الاعتماد":"لا يفتح الدراسة بمفرده"}</p>
         {s.payment==="confirmed"?<StatementExport title="تأكيد دفع قسط" columns={["الطلب","المادة","القسط","المبلغ","الحالة"]}
           rows={[[item.id,item.title,String(s.seq),egpMinor(s.amount),"مؤكد"]]}/>:
           s.payment!=="none"?<p>قيد المراجعة</p>:s===next?
           <FilePayment stage={s.seq} order={item.id} payer={payer} methods={methods}/>:<p>بانتظار سداد القسط السابق</p>}
       </article>)}
     </section>;
   })}
 </section>;
}

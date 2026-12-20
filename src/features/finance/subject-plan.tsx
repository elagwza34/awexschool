"use client";

import {useActionState} from "react";
import {StatementExport} from "@/shared/components/statement-export";
import {FilePayment} from "./payment-form";
import {egpMinor} from "./money";
import {publishSubjectPlan} from "./subject-plan-action";

type Line={id:string;title:string;amount:string;payment:string};
export type Plan={booking:string;lines:Line[];schedule:{id:string;amount:string;due:string}[];grace:number;expires:string};
const cairo=(v:string)=>new Date(v).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});

export function PublishPlan({plan}:{plan:Plan}){
 const [feedback,action,pending]=useActionState(publishSubjectPlan,"");
 return <form action={action} className="soft-card grid gap-3 p-4">
   <h3 className="font-bold">جدولة أقساط المواد</h3>
   <bdi className="break-all">{plan.booking}</bdi>
   <input type="hidden" name="booking" value={plan.booking}/>
   <p>أول موعد هو الدفعة المقدمة. اختر مواعيد مختلفة بتوقيت القاهرة. آخر موعد مع السماح لا يتجاوز {cairo(plan.expires)}. التفعيل بعد سداد الجميع والموافقة.</p>
   {plan.lines.map(line=><label key={line.id}>{line.title} · {egpMinor(line.amount)}
     <input type="hidden" name="item" value={line.id}/>
     <input className="field" type="datetime-local" name={"due-"+line.id} required/>
   </label>)}
   <label>مهلة السماح بالدقائق<input type="number" name="grace" required min="0" className="field"/></label>
   <button disabled={pending} className="min-h-11 underline">نشر خطة الأقساط للحجز</button>
   <p role="status">{feedback}</p>
 </form>;
}

export function SubjectPlan({plan,payer,methods}:{plan:Plan;payer:string;methods:Parameters<typeof FilePayment>[0]["methods"]}){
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

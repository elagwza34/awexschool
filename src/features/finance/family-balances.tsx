"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";
import {StatementExport} from "@/shared/components/statement-export";
import {egpMinor} from "./money";

type Balance={
 student:string;name:string;title:string;opened:string;amount:string;paid:string;refunded:string;remaining:string;
 cancelled:boolean;exportable:boolean;
 schedule:{amount:string;due:string;grace:number;paid:boolean}[];
 receipts:{reference:string;date:string;amount:string}[];
};
const date=(s:string)=>new Date(s).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
const columns=["الابن","الخدمة","تاريخ الطلب","قيمة الطلب","المحصّل","المسترد","المتبقي","الحالة"];
const row=(b:Balance)=>[b.name,b.title,date(b.opened),egpMinor(b.amount),egpMinor(b.paid),egpMinor(b.refunded),egpMinor(b.remaining),b.cancelled?"ملغى":"مسجّل"];

export function FamilyBalances({data,fixedStudent}:{data:Balance[];fixedStudent?:string}){
 const [student,setStudent]=useState("");
 if(!data.length)return null;
 const children=new Map(data.map(b=>[b.student,b.name]));
 const scope=data.filter(b=>!student||student===b.student);
 const authorized=scope.filter(b=>b.exportable);
 async function verify(){
   const result=await createClient().rpc("family_balances",{p_student:fixedStudent||student||null,p_export:true});
   return !result.error&&authorized.length>0&&JSON.stringify(result.data)===JSON.stringify(authorized);
 }
 return <section className="soft-card min-w-0 space-y-3 p-4">
   <h2 className="font-bold">كشف التزامات الأبناء</h2>
   <p>يعرض المبالغ المحصّلة دون بيانات الدافعين الآخرين. لا يضاف المسترد إلى الرصيد المطلوب مجددًا.</p>
   <ResponsiveFilters values={{student}} apply={v=>setStudent(v.student)}>{(draft,change)=><label>تصفية الكشف بالابن<select className="field" value={draft.student} onChange={e=>change({student:e.target.value})}>
     <option value="">جميع الأبناء المصرح بهم</option>
     {[...children].map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>}</ResponsiveFilters>
   <p>إجمالي المتبقي في الطلبات المعروضة {egpMinor(scope.reduce((total,b)=>total+BigInt(b.remaining),BigInt(0)))}</p>
   {scope.map((b,i)=><details key={b.student+b.opened+i} className="border-t py-3">
     <summary className="cursor-pointer">{b.name} · {b.title} · المتبقي {egpMinor(b.remaining)}</summary>
     <dl className="grid gap-2 py-3 sm:grid-cols-3">{row(b).slice(2).map((value,j)=><div key={j}><dt>{columns[j+2]}</dt><dd>{value}</dd></div>)}</dl>
     {b.schedule.map((line,j)=><p key={j}>قسط {egpMinor(line.amount)} · {date(line.due)} · {line.paid?"تم التحصيل":"غير محصّل"} · مهلة السماح بالدقائق {line.grace}</p>)}
     {b.exportable&&b.receipts.map((r,j)=><div key={j} className="border-t py-2">
       <p>إيصال تحصيل {egpMinor(r.amount)} · {date(r.date)}</p>
       <StatementExport check={verify} title={"إيصال تحصيل "+r.reference} columns={["المرجع","الابن","الخدمة","المحصّل","تاريخ التحصيل"]} rows={[[r.reference,b.name,b.title,egpMinor(r.amount),date(r.date)]]}/>
     </div>)}
   </details>)}
   {scope.length!==authorized.length&&<p>التصدير يشمل فقط الأبناء المصرح بتصدير بياناتهم.</p>}
   <StatementExport check={verify} title="كشف التزامات الأبناء" columns={columns} rows={authorized.map(row)}/>
 </section>;
}

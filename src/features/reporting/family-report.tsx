"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import {useState} from "react";
import {StatementExport, type ExportCheck} from "@/shared/components/statement-export";

type Row={title:string;date:string};
type Data={results:(Row&{score:number;maximum:number})[];work:(Row&{submitted:string|null;course:string;reviewed:boolean})[];notes:(Row&{note:string})[]};
const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"});
function day(value:string){
 const fields=parts.formatToParts(new Date(value));
 return ["year","month","day"].map(k=>fields.find(f=>f.type===k)?.value).join("-");
}

export function FamilyReport({data,check}:{check?:ExportCheck;data:Data}){
 const [filter,setFilter]=useState("");
 const months=[...new Set([...data.results,...data.work,...data.notes].map(r=>day(r.date).slice(0,7)))].sort().reverse();
 if(!months.length)return null;
 const inMonth=(r:Row)=>day(r.date).startsWith(filter);
 const work=data.work.filter(inMonth);
 const columns=["التاريخ","النوع","العنوان","البيان"];
 const rows=[
 ...data.results.filter(inMonth).map(r=>[day(r.date),"محاولة معلنة",r.title,r.score+" / "+r.maximum]),
 ...work.map(r=>[day(r.date),"واجب",r.course+" · "+r.title,!r.submitted?"لم يسلّم":r.reviewed?"تمت المراجعة":"تم التسليم"]),
 ...data.notes.filter(inMonth).map(r=>[day(r.date),"ملاحظة معتمدة",r.title??"",r.note])
 ].sort((a,b)=>b[0].localeCompare(a[0]));
 return <section className="soft-card min-w-0 space-y-3 p-4">
  <h2 className="font-bold">النتائج والواجبات والملاحظات المعتمدة</h2>
  <ResponsiveFilters values={{filter}} defaults={{filter:""}} apply={next=>setFilter(next.filter)}>{(draft,change)=><label>شهر إعلان النتيجة أو إسناد الواجب أو اعتماد الملاحظة
   <select className="field" value={draft.filter} onChange={e=>change({filter:e.target.value})}>
    <option value="">جميع الفترات</option>{months.map(m=><option key={m}>{m}</option>)}
   </select>
  </label>}</ResponsiveFilters>
  {work.length>0&&<p>تسليم الواجبات المتاحة · {work.filter(w=>w.submitted).length} من {work.length}</p>}
  <div className="overflow-auto"><table className="w-full"><thead><tr>{columns.map(c=><th className="p-2" key={c}>{c}</th>)}</tr></thead>
   <tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td className="break-words p-2" key={j}>{v}</td>)}</tr>)}</tbody>
  </table></div>
  <StatementExport check={check} title={"التقرير الأكاديمي "+filter} columns={columns} rows={rows}/>
 </section>;
}

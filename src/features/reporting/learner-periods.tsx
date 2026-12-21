"use client";

import {useState} from "react";
import {StatementExport, type ExportCheck} from "@/shared/components/statement-export";

type Period={service:string;title:string;period:string;present:number;late:number;absent:number;excused:number;pending:number};
const rate=(r:Period)=>{
 const n=r.present+r.late+r.absent;
 return n?100*(r.present+r.late)/n:null;
};
export function LearnerPeriods({data,check}:{check?:ExportCheck;data:Period[]}){
 const periods=Array.from(new Set(data.map(r=>r.period)));
 const [current,setCurrent]=useState(periods[0]);
 const [previous,setPrevious]=useState(periods[1]??"");
 if(!current)return null;
 const columns=["المجموعة أو الفصل","الشهر","حاضر","متأخر","غائب","بعذر","غير محسوم","نسبة الحضور","شهر المقارنة","النسبة السابقة","الفرق بالنقاط المئوية"];
 const rows=data.filter(r=>r.period===current).map(r=>{
   const prior=data.find(p=>p.service===r.service&&p.period===previous&&previous<current);
   const value=rate(r),old=prior?rate(prior):null;
   return [r.title,current,r.present,r.late,r.absent,r.excused,r.pending,
    value===null?"—":value.toFixed(1)+"%",prior?previous:"—",old===null?"—":old.toFixed(1)+"%",
    old===null||value===null||prior?.pending||r.pending?"—":(value-old).toFixed(1)].map(String);
 });
 return <section className="soft-card min-w-0 space-y-3 p-4">
  <h2 className="font-bold">الحضور الشهري حسب المجموعة والفصل</h2>
  <div className="flex flex-wrap gap-3">
   <label>الشهر<select className="field" value={current} onChange={e=>{setCurrent(e.target.value);setPrevious("");}}>
    {periods.map(p=><option key={p}>{p}</option>)}</select></label>
   <label>المقارنة مع<select className="field" value={previous} onChange={e=>setPrevious(e.target.value)}>
    <option value="">دون مقارنة</option>{periods.filter(p=>p<current).map(p=><option key={p}>{p}</option>)}</select></label>
  </div>
  <p>النسبة مؤقتة عند وجود حضور غير محسوم. لا تظهر الفروق إلا لفترتين مكتملتين في المجموعة نفسها.</p>
  <div className="overflow-auto"><table className="w-full text-start"><thead><tr>{columns.map(c=><th key={c} className="p-2">{c}</th>)}</tr></thead>
  <tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td className="p-2" key={j}>{v}</td>)}</tr>)}</tbody></table></div>
  <StatementExport check={check} title={"حضور "+current} columns={columns} rows={rows}/>
 </section>;
}

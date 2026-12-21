"use client";

import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";
import {StatementExport,type ExportCheck} from "@/shared/components/statement-export";

type Report={
  id:string;version:number;issued:string;previous:string|null;
  data:{
    grades:{title:string;score:number;maximum:number;date:string}[];
    attendance:{title:string;present:number;late:number;absent:number;excused:number;pending:number}[];
  }
};

export function FamilyArchive({student,month,check}:{student:string;month:string;check?:ExportCheck}){
  const [period,setPeriod]=useState(month);
  const [reports,setReports]=useState<Report[]>([]);
  const [index,setIndex]=useState(0);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [grades,setGrades]=useState(true);
  const [attendance,setAttendance]=useState(true);
  const current=reports[index];
  async function load(issue:boolean){
    setBusy(true);
    setMessage("");
    setReports([]);
    setIndex(0);
    try{
      const {data,error}=await createClient().rpc("family_month_archive",{p_student:student,p_month:period+"-01",p_issue:issue});
      if(error||!Array.isArray(data))throw Error();
      setReports(data);
      if(!data.length)setMessage(issue?"لا توجد نتائج منشورة أو حصص مكتملة لهذا الشهر.":"لا توجد نسخة محفوظة لهذا الشهر.");
    }catch{setMessage("تعذّر الوصول للتقرير. تحقّق من صلاحياتك وأعد المحاولة.");}
    finally{setBusy(false);}
  }
  const rows=!current?[]:[
    ...(grades?current.data.grades.map(r=>["نتيجة معلنة",r.title,r.score+" / "+r.maximum,new Date(r.date).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo"})]):[]),
    ...(attendance?current.data.attendance.map(r=>{
      const count=r.present+r.late+r.absent;
      const rate=count?((r.present+r.late)*100/count).toFixed(1)+"%":"غير متاح";
      return ["حضور",r.title,rate+(r.pending?" مؤقتة":""),"حاضر "+r.present+" · متأخر "+r.late+" · غائب "+r.absent+" · بعذر "+r.excused+" · غير محسوم "+r.pending];
    }):[])
  ];
  const columns=["القسم","العنوان","النتيجة","التفاصيل"];
  return <section className="soft-card grid min-w-0 gap-3 p-4">
    <h2 className="font-bold">أرشيف النتائج والحضور</h2>
    <p>يعتمد شهر النتيجة على أول إعلان لها. إصدار التقرير مرة أخرى يحفظ نسخة جديدة عند تغيّر البيانات فقط.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label>شهر التقرير<input type="month" className="field" max={month} value={period} disabled={busy}
        onChange={e=>{setPeriod(e.target.value);setReports([]);setMessage("");}}/></label>
      <button type="button" className="min-h-11 underline" disabled={busy||!period||period>month} onClick={()=>load(false)}>عرض الأرشيف</button>
      <button type="button" className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={busy||!period||period>month} onClick={()=>load(true)}>إصدار تقرير محدّث</button>
    </div>
    <p role="status">{busy?"جارٍ تحميل التقرير…":message}</p>
    {current&&<>
      <label>النسخة<select className="field" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {reports.map((r,i)=><option key={r.id} value={i}>{r.version} · {r.previous?"محدّثة":"أصلية"} · {new Date(r.issued).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</option>)}
      </select></label>
      <div className="flex flex-wrap gap-4">
        <label><input type="checkbox" checked={grades} onChange={e=>setGrades(e.target.checked)}/> النتائج</label>
        <label><input type="checkbox" checked={attendance} onChange={e=>setAttendance(e.target.checked)}/> الحضور</label>
      </div>
      {!rows.length?<p>لا بيانات في الأقسام المختارة.</p>:<div className="overflow-auto"><table className="w-full text-start">
        <thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td className="p-2" key={j}>{v}</td>)}</tr>)}</tbody>
      </table></div>}
      <StatementExport check={check} title={"متابعة "+period+" نسخة "+current.version} columns={columns} rows={rows}/>
    </>}
  </section>;
}

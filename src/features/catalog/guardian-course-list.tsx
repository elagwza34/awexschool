"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import Link from "next/link";
import { useState } from "react";

type Lesson = {title:string; completed:string|null; attachment:boolean; exercise:boolean};
export type GuardianPlan = {
  course:string; title:string; active:boolean;
  groups:{name:string; active:boolean}[];
  units:{title:string; lessons:Lesson[]}[];
};
export type CourseRow = {id:string; title:string; status:string; plan?:GuardianPlan};
const date = new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeZone:"Africa/Cairo"});

export function GuardianCourseList({student,name,rows,communication,finance}:{
  student:string; name:string; rows:CourseRow[]; communication:boolean; finance:boolean;
}){
  const [table,setTable]=useState(false);
  const [filter,setFilter]=useState("all");
  const visible=rows.filter(r=>filter==="all" || (r.plan ? (r.plan.active?"current":"past") : "requests")===filter);
  const details=({id,plan}:CourseRow)=>{
    if(!plan)return null;
    const dates=plan.units.flatMap(u=>u.lessons.flatMap(l=>l.completed?[Date.parse(l.completed)]:[])).filter(Number.isFinite);
    const contact=communication&&plan.active ? "/messages?student="+student+"&course="+id : null;
    return <div className="space-y-2">
      <p>{plan.active?"متاح للطالب":"الوصول غير نشط"}</p>
      {dates.length>0&&<p>آخر إكمال مسجّل · {date.format(Math.max(...dates))}</p>}
      {plan.groups.map((group,i)=><div key={i}>
        {group.name} · {group.active?"مجموعة حالية":"مجموعة غير نشطة"}
        {contact&&group.active&&<Link href={contact} className="block text-primary underline">مراسلة مدرس المقرر بشأن المجموعة</Link>}
      </div>)}
      {plan.units.length>0&&<details>
        <summary className="cursor-pointer font-semibold">{plan.active?"خطة المقرر":"سجل الدروس المكتملة"}</summary>
        {plan.units.map((unit,i)=><div className="mt-3" key={i}>
          <strong>{unit.title}</strong>
          {unit.lessons.map((lesson,j)=><p key={j}>
            {lesson.title} · نص{lesson.attachment?" · مرفق":""}{lesson.exercise?" · تدريب":""} · {lesson.completed?"مكتمل":"لم يكتمل"}
          </p>)}
        </div>)}
      </details>}
      {contact&&<Link className="block text-primary underline" href={contact}>التواصل مع مدرس المقرر</Link>}
    </div>;
  };
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center gap-3">
      <ResponsiveFilters values={{filter}} defaults={{filter:"all"}} apply={next=>setFilter(next.filter)}>{(draft,change)=><label>عرض المقررات
        <select className="field" value={draft.filter} onChange={event=>change({filter:event.target.value})}>
          <option value="all">الكل</option><option value="current">الحالية</option>
          <option value="past">غير النشطة</option><option value="requests">طلبات الالتحاق</option>
        </select>
      </label>}</ResponsiveFilters>
      <button type="button" className="min-h-11 rounded-lg border px-4" onClick={()=>setTable(!table)}>
        {table?"عرض كبطاقات":"عرض كجدول"}
      </button>
      {finance&&<Link href={"/finance?tab=orders&student="+student} className="text-primary underline">اشتراكات {name}</Link>}
    </div>
    {!visible.length?<p>لا توجد نتائج لهذا الاختيار.</p>:table?
      <div className="soft-card overflow-x-auto p-3"><table className="w-full text-start">
        <caption>مقررات {name}</caption>
        <thead><tr><th>المقرر</th><th>الالتحاق</th><th>الخطة والمجموعة</th></tr></thead>
        <tbody>{visible.map(row=><tr id={"course-"+row.id} className="scroll-mt-24 border-t align-top" key={row.id}>
          <th scope="row" className="break-words p-2">{row.title}</th><td className="p-2">{row.status}</td>
          <td className="p-2">{details(row)}</td>
        </tr>)}</tbody>
      </table></div>:
      <ul className="grid gap-3">{visible.map(row=><li id={"course-"+row.id} tabIndex={-1} key={row.id} className="scroll-mt-24 soft-card space-y-2 break-words p-4">
        <h2 className="font-bold">{row.title}</h2>
        <p>الطالب: {name} · {row.status}</p>
        {details(row)}
      </li>)}</ul>}
  </section>;
}

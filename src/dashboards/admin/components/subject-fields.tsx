"use client";
import { useState } from "react";
import { branches, schoolYear, systems, type SubjectDetails } from "@/features/structure/subject-catalog";

export type GradeChoice = {id:string; name:string; stage_id:string};

export function SubjectFields({item,grades}:{item?:SubjectDetails;grades:GradeChoice[]}) {
  const [rows,setRows] = useState(() => (item?.grade_subjects ?? []).filter(x=>x.academic_year===schoolYear));
  return <fieldset className="grid w-full min-w-0 gap-3 text-sm sm:grid-cols-2">
    <legend className="mb-2 font-bold">تفاصيل المادة · ٢٠٢٦ / ٢٠٢٧</legend>
    <input type="hidden" name="revision" value={item?.catalog_revision ?? -1}/>
    <label>الاسم بالإنجليزية<input dir="ltr" name="name_en" className="field" defaultValue={item?.name_en??""} maxLength={120}/></label>
    <label>النوع<select name="category" className="field" defaultValue={item?.category??"school"}>
      <option value="school">منهج مدرسي</option><option value="extra">دورة إضافية</option><option value="custom">مخصصة</option>
    </select></label>
    <label>ترتيب العرض<input type="number" min="0" max="999999" className="field" name="position" required defaultValue={item?.position??1000}/></label>
    <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={item?.active??true}/>مفعّلة</label>
    <label className="col-span-full">الوصف<textarea name="description" maxLength={800} className="field" defaultValue={item?.description??""}/></label>
    <fieldset className="col-span-full flex flex-wrap gap-3"><legend>لغات التدريس</legend>
      {Object.entries({ar:"عربي",en:"إنجليزي",fr:"فرنسي",de:"ألماني"}).map(([key,label])=>
        <label key={key}><input type="checkbox" name="languages" value={key} defaultChecked={(item?.languages??["ar"]).includes(key)}/> {label}</label>)}
    </fieldset>
    <div className="col-span-full space-y-2">
      <p>الصفوف والأنظمة · الروابط قيد المراجعة لا تظهر للطلاب.</p>
      {rows.map((row,i)=><div key={i} className="flex flex-wrap gap-1 border-b pb-2">
        <select className="field min-w-0 flex-1 basis-40" aria-label="الصف الدراسي" required value={row.grade_id} onChange={e=>setRows(rows.map((r,n)=>i===n?{...r,grade_id:e.target.value}:r))}>
          <option value="">اختر الصف</option>
          {grades.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {(["school_system","branch"] as const).map(k=><select key={k} className="field flex-1 basis-28" aria-label={k==="branch"?"الشعبة":"النظام"} value={row[k]} onChange={e=>setRows(rows.map((r,n)=>i===n?{...r,[k]:e.target.value}:r))}>
          {Object.entries(k==="branch"?branches:systems).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>)}
        <button type="button" className="px-2 text-red-700" onClick={()=>setRows(rows.filter((_,n)=>n!==i))}>فك الربط</button>
      </div>)}
      <input name="links" type="hidden" value={JSON.stringify(rows)}/>
      <button type="button" className="min-h-11 text-primary underline" onClick={()=>setRows([...rows,{grade_id:"",school_system:"arabic",branch:"common",academic_year:schoolYear}])}>إضافة صف</button>
    </div>
  </fieldset>;
}

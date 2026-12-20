"use client";

import {useRouter} from "next/navigation";
import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";
import type {IndicatorPolicy} from "./student-indicator";

export function IndicatorSettings({policy}:{policy:IndicatorPolicy|null}){
  const router=useRouter();
  const [response,setResponse]=useState("");
  return <details className="soft-card p-4">
    <summary className="cursor-pointer font-bold">المؤشر الأكاديمي للطالب</summary>
    <form className="grid gap-3 py-3" action={async form=>{
      const value=(key:string)=>Number(form.get(key));
      if(value("attendance")+value("lessons")!==100){setResponse("يجب أن يكون مجموع الوزنين 100.");return;}
      const result=await createClient().rpc("configure_student_indicator",{p_revision:policy?.revision??0,
        p_attendance:value("attendance"),p_lessons:value("lessons"),p_coverage:value("minimum_coverage"),
        p_risk:value("risk_below"),p_enabled:form.has("enabled")});
      setResponse(result.data===true?"حُفظت السياسة":"تعذر الحفظ. حدّث الصفحة وتحقق من القيم والصلاحيات.");
      if(result.data===true)router.refresh();
    }}>
      <p>الوزن صفر يستبعد المكوّن. الحد الأدنى للاكتمال يخص تسجيل الحضور. لا يُحسب المؤشر عند نقص بيانات مكوّن مطلوب.</p>
      {([["attendance","وزن الحضور"],["lessons","وزن تقدم الدروس"],["minimum_coverage","أقل اكتمال للحضور"],["risk_below","اقتراح الدعم تحت نسبة"]] as const).map(([key,label])=>
        <label key={key}>{label} %<input className="field" type="number" required name={key} min={key==="minimum_coverage"?1:0} max={100} defaultValue={policy?.[key]}/></label>)}
      <label><input name="enabled" type="checkbox" defaultChecked={policy?.enabled}/> إظهار المؤشر للطلاب وأولياء الأمور المرتبطين</label>
      <button className="min-h-11 underline">حفظ السياسة</button>
      <p role="status">{response}</p>
    </form>
  </details>;
}

"use client";

import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";

export function FamilySchedule(){
  const [value,setValue]=useState<number|null>(null);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  async function update(months:number|null){
    setPending(true);
    try{
      const {data,error}=await createClient().rpc("family_report_settings",{p_months:months});
      if(error||typeof data!=="number")throw Error();
      setValue(data);
      setMessage(data===0?"الإصدار التلقائي متوقف.":"الإصدار كل "+data+" شهر.");
    }catch{setMessage("تعذّر قراءة أو حفظ إعدادات الإصدار.");}
    finally{setPending(false);}
  }
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">دورية تقارير الأسرة</h2>
    <p>يبدأ احتساب الدورة من الشهر الحالي. يصدر تقرير لكل شهر مكتمل من الدورة، وتُراجع النسخ السابقة يوميًا عند تفعيل الدورية.</p>
    <button className="min-h-11 underline" type="button" disabled={pending} onClick={()=>update(null)}>عرض إعداد الدورية</button>
    <p role="status">{message}</p>
    {value!==null&&<form key={value} className="flex flex-wrap items-end gap-3" onSubmit={e=>{
      e.preventDefault();
      void update(Number(new FormData(e.currentTarget).get("months")));
    }}>
      <label>عدد الشهور بين الإصدارات (صفر للإيقاف)<input className="field" defaultValue={value} name="months" type="number" required min={0}/></label>
      <button disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">حفظ الدورية</button>
    </form>}
  </section>;
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

const labels = {required:"مطلوب إثبات",submitted:"مستند قيد المراجعة",accepted:"تم قبول الإثبات",declined:"مطلوب استبدال المستند"};
export type Evidence = {id:string;request:string;stage:keyof typeof labels;note:string|null;recorded:string;current_step:boolean};

export function FamilyDocuments({id,admin,closed,steps}:{id:string;admin:boolean;closed:boolean;steps:Evidence[]}) {
  const router = useRouter();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const current=steps.find(step=>step.current_step);
  const submitted=current?.stage==="submitted";
  if(!steps.length && (!admin || closed)) return null;

  async function act(form:HTMLFormElement,download=false){
    if(busy)return;
    setBusy(true);
    setMessage("");
    try{
      const fields=new FormData(form);
      if(download && current){
        const res=await fetch("/api/family-document?document="+current.id,{method:"POST"});
        if(!res.ok)throw Error();
        const link=document.createElement("a");
        link.href=URL.createObjectURL(await res.blob());
        link.download=res.headers.get("Content-Disposition")?.split("filename=")[1]??"relationship";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        return;
      }
      if(admin){
        const result=await createClient().rpc("family_evidence_review",{
          p_request:id,p_previous:current?.id??null,p_stage:fields.get("stage"),p_note:fields.get("note"),
        });
        if(result.error || result.data!==true)throw Error();
      }else{
        if(!current)throw Error();
        const res=await fetch("/api/family-document?request="+id+"&previous="+current.id,{method:"POST",body:fields});
        if(!res.ok)throw Error();
      }
      form.reset();
      setMessage("تم حفظ الإجراء.");
      router.refresh();
    }catch{setMessage("تعذر تنفيذ الإجراء. راجع المستند وحالة الطلب ثم حدّث الصفحة.");}
    finally{setBusy(false);}
  }

  return <section className="grid gap-2 rounded-lg border border-border p-3">
    <h4 className="font-semibold">إثبات صلة القرابة</h4>
    {steps.length>0 && <ol>{steps.map(row=><li key={row.id} className="break-words">
      {labels[row.stage]} · {new Date(row.recorded).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}
      {row.note && <p>{row.note}</p>}
    </li>)}</ol>}
    {!closed && (admin ? current?.stage!=="required" : current && ["required","declined"].includes(current.stage)) &&
      <form key={current?.id??id} className="grid gap-2" onSubmit={e=>{e.preventDefault();void act(e.currentTarget);}}>
        {admin ? <>
          {submitted && <button type="button" disabled={busy} className="min-h-11 underline"
            onClick={e=>void act(e.currentTarget.form!,true)}>تنزيل المستند للمراجعة</button>}
          <label>إجراء الإثبات<select name="stage" className="field" required defaultValue="">
            <option value="" disabled>اختر الإجراء</option>
            <option value="required">{steps.length?"طلب دليل إضافي":"طلب مستند"}</option>
            {submitted && <><option value="accepted">قبول المستند بعد مراجعته</option><option value="declined">رفض وطلب بديل</option></>}
          </select></label>
          <label>المطلوب أو سبب القرار للولي دون بيانات حساسة<textarea className="field" name="note" minLength={3} maxLength={500} required/></label>
        </> : <label>أرفق المطلوب فقط بصيغة PDF أو PNG أو JPEG حتى ٥ ميجابايت
          <input className="field" type="file" name="file" required accept="image/jpeg,image/png,application/pdf"/></label>}
        <button className="min-h-11 rounded-lg border border-border" disabled={busy}>{admin?"حفظ إجراء الإثبات":"رفع الإثبات للمراجعة"}</button>
      </form>}
    {message && <p role="status">{message}</p>}
  </section>;
}

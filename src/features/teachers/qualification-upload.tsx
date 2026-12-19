"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function QualificationUpload(){
  const [status,setStatus]=useState("");
  const router=useRouter();
  return <form className="grid gap-3" onSubmit={async e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    data.set("request",crypto.randomUUID());
    setStatus("جارٍ الرفع");
    const res=await fetch("/api/portal-file",{method:"POST",body:data}).catch(()=>null);
    setStatus(res?.ok?"تم الإرسال للمراجعة":"تعذر رفع المستند. راجع الحجم والنوع وحالة الطلب.");
    if(res?.ok) router.refresh();
  }}>
    <label>صورة المؤهل أو ملف PDF حتى ٥ ميجابايت<input type="file" required className="field" name="file" accept="image/png,image/jpeg,application/pdf"/></label>
    <button className="min-h-11 underline" disabled={status==="جارٍ الرفع"}>طلب التحقق من المؤهل</button>
    <p role="status">{status}</p>
  </form>;
}

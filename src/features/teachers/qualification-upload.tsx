"use client";
import {sendDocuments} from "./document-upload";
import {DocumentField} from "./document-field";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function QualificationUpload({limit}:{limit:number}){
  const [status,setStatus]=useState("");
  const [progress,track]=useState(0);
  const router=useRouter();
  return <form className="grid gap-3" onSubmit={async e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    data.set("request",crypto.randomUUID());
    setStatus("جارٍ الرفع");
    const res=await sendDocuments("/api/portal-file",data,track).catch(()=>null);
    setStatus(res?.ok?"تم الإرسال للمراجعة":"تعذر رفع المستند. راجع الحجم والنوع وحالة الطلب.");
    if(res?.ok) router.refresh();
  }}>
    <DocumentField name="file" label="مستند المؤهل" required limit={limit}/>
    {status==="جارٍ الرفع"&&<progress max={100} value={progress} aria-label={status}/>}
    <button className="min-h-11 underline" disabled={status==="جارٍ الرفع"}>طلب التحقق من المؤهل</button>
    <p role="status">{status}</p>
  </form>;
}

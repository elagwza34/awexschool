"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/browser";

type History={permission:string|null;versions:{at:string;answer:string;feedback?:string}[]};

export function Revisions({task,student,submitted,open=true}:{task:string;student:string;submitted?:string;open?:boolean}){
 const router=useRouter();
 const [history,setHistory]=useState<History>();
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 async function load(){
   const {data,error}=await createClient().rpc("homework_revisions",{p_task:task,p_student:student});
   if(error||!data){setHistory(undefined);setNotice("لا يتوفر سجل مراجعات لهذا الواجب.");return;}
   setHistory(data);
 }
 async function save(form:FormData){
   setBusy(true);
   try{
    const db=createClient();
    const result=submitted?await db.rpc("permit_revision",{p_task:task,p_student:student,p_at:submitted}):
     await db.rpc("replace_homework",{p_task:task,p_permission:history?.permission,p_answer:form.get("answer")});
    if(result.error||!result.data){setNotice("تعذر الحفظ. تحقق من الإذن وموعد التسليم وتغيير الإجابة.");return;}
    setNotice(submitted?"تم السماح بإعادة التسليم مرة واحدة.":"تم حفظ النسخة الجديدة.");
    await load();
    router.refresh();
   }finally{setBusy(false);}
 }
 return <details onToggle={e=>{if(e.currentTarget.open)void load();}}>
   <summary className="cursor-pointer py-2 font-semibold">سجل الإجابات وإعادة التسليم</summary>
   {history?.versions.map(v=><article key={v.at} className="my-2 border-b">
     <time dateTime={v.at}>{new Date(v.at).toLocaleString("ar-EG")}</time>
     <p className="whitespace-pre-wrap break-words">{v.answer}</p>
     {v.feedback&&<p className="whitespace-pre-wrap break-words">التعليق السابق · {v.feedback}</p>}
   </article>)}
   {history&&open&&(submitted?!history.permission:!!history.permission)?<form action={save} className="grid gap-2">
    {!submitted&&<label>الإجابة الجديدة<textarea className="field" required maxLength={10000} name="answer"/></label>}
    <button className="min-h-11 underline" disabled={busy}>{submitted?"السماح بإعادة التسليم":"إرسال النسخة الجديدة"}</button>
   </form>:history&&<p>{!open?"انتهت مهلة التسليم.":submitted?"الإذن متاح للطالب.":"تحتاج إعادة التسليم إلى إذن المدرس."}</p>}
   <p role="status">{notice}</p>
 </details>;
}

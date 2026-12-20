"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/browser";

export function MessageReport({message}:{message:string}){
  const [status,setStatus]=useState("");
  return <details>
    <summary className="cursor-pointer py-2 text-xs underline">إبلاغ سري عن الرسالة</summary>
    <form className="grid gap-2" action={async form=>{
      const {data}=await createClient().rpc("report_chat_message",{p_message:message,p_reason:form.get("reason")});
      setStatus(data===true?"تم تسجيل البلاغ للمراجعة":"تعذر الإرسال. تحقق من الأهلية أو وجود بلاغ سابق.");
    }}>
      <label>سبب البلاغ<textarea className="field" required minLength={3} maxLength={500} name="reason"/></label>
      <button className="min-h-11 underline">إرسال للمراجعة</button>
      <p role="status">{status}</p>
    </form>
  </details>;
}

type Evidence={body:string;reason:string;at:string;file:boolean};
export function ReviewReport({id}:{id:string}){
  const [item,setItem]=useState<Evidence|null>(null);
  const [status,setStatus]=useState("");
  const [closed,setClosed]=useState(false);
  const router=useRouter();
  if(closed)return <p role="status">تم توثيق القرار وإغلاق البلاغ.</p>;
  return <details onToggle={event=>{if(!event.currentTarget.open)setItem(null);}}>
    <summary className="cursor-pointer py-2">بلاغ سري عن رسالة</summary>
    {item&&<div className="space-y-2 whitespace-pre-wrap break-words">
      <p>البلاغ · {item.reason}</p><p>نص الرسالة · {item.body}</p>
      {item.file&&<p>يرتبط بالرسالة مرفق خاص.</p>}
    </div>}
    <form key={item?"decision":"reason"} className="grid gap-2" action={async form=>{
      const {data}=await createClient().rpc("review_chat_report",{p_case:id,p_reason:form.get("reason"),p_close:!!item});
      if(!data){setItem(null);setStatus("تعذر التنفيذ. راجع التفويض وحالة البلاغ.");return;}
      setStatus("");
      if(data.closed){setClosed(true);setItem(null);router.refresh();}
      else setItem(data);
    }}>
      <label>{item?"قرار المراجعة وأسبابه دون توقيع عقوبة تلقائية":"سبب الاطلاع"}
        <textarea name="reason" className="field" required minLength={3} maxLength={500}/>
      </label>
      <button className="min-h-11 underline">{item?"توثيق القرار وإغلاق البلاغ":"فتح الدليل وتسجيل الاطلاع"}</button>
      <p role="status">{status}</p>
    </form>
  </details>;
}

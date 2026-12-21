"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/browser";

type Option={attempt:string;revision:number;ordinal:number;title:string;at:string};
type Review={id:string;title:string;ordinal:number;note:string|null;reply:string|null;decision:boolean|null;escalate:boolean};
type Cases={options:Option[];history:Review[]};
const label=(item:Option|Review)=>item.title+" · "+(item.ordinal?"سؤال "+item.ordinal:"طلب محاولة تعويضية");

export function GuardianExams({student,cases}:{student:string;cases:Cases}){
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  if(!cases.options.length&&!cases.history.length)return null;
  async function send(input:{id:string}|{item:Option;form:HTMLFormElement}){
    if(busy)return;
    setBusy(true);
    try{
      const db=createClient();
      const result="id" in input?
        await db.rpc("escalate_guardian_exam_petition",{p_student:student,p_request:input.id}):
        await db.rpc("submit_guardian_exam_petition",{p_student:student,p_attempt:input.item.attempt,
          p_ordinal:input.item.ordinal,p_revision:input.item.revision,p_body:new FormData(input.form).get("reason"),p_token:crypto.randomUUID()});
      if(result.error||result.data!==true){
        setMessage("تعذّر إرسال الطلب. راجع الصلاحيات والطلبات السابقة ووقت الامتحان.");
        return;
      }
      if("form" in input)input.form.reset();
      setMessage("تم إرسال الطلب للمراجعة.");
      router.refresh();
    }catch{setMessage("انقطع الاتصال. راجع سجل الطلبات قبل المحاولة مرة أخرى.");}
    finally{setBusy(false);}
  }
  return <details className="space-y-3 border-t pt-3">
    <summary className="cursor-pointer font-bold text-primary">مراجعة درجات الامتحان وطلبات التعويض</summary>
    {!!cases.options.length&&<form className="grid min-w-0 gap-3" onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const item=cases.options[Number(new FormData(form).get("question"))];
      if(item)void send({item,form});
    }}>
      <label>السؤال أو المحاولة<select className="field" name="question" defaultValue="" required>
        <option value="" disabled>اختر الطلب</option>
        {cases.options.map((item,i)=><option key={item.attempt+":"+item.ordinal+":"+item.revision} value={i}>
          {label(item)} · {new Date(item.at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}
        </option>)}
      </select></label>
      <label>سبب مراجعة الامتحان<textarea className="field" name="reason" required minLength={3} maxLength={1000}/></label>
      <button className="min-h-11 underline" disabled={busy}>إرسال للمدرس</button>
    </form>}
    {cases.history.map(entry=><div key={entry.id} className="break-words border-t py-2">
      <p>{label(entry)} · {entry.decision===null?"قيد المراجعة":entry.decision?"مقبول":"مرفوض"}</p>
      {entry.note&&<p>المدرس · {entry.note}</p>}
      {entry.reply&&<p>الإدارة · {entry.reply}</p>}
      {entry.escalate&&<button type="button" className="min-h-11 underline" onClick={()=>send({id:entry.id})} disabled={busy}>تصعيد اعتراض الامتحان</button>}
    </div>)}
    <p role="status">{message}</p>
  </details>;
}

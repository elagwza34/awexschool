"use client";

import {useRouter} from "next/navigation";
import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";

export type HomeworkCase={
  id:string;task:string;title:string;learner:string;body:string;decision:boolean|null;
  reply:string|null;until_day:string|null;submitted:boolean;due:string;
};

export function HomeworkException({review,student,task,submitted,latest}:{
  review?:HomeworkCase;student?:string;task?:string;submitted?:boolean;latest?:HomeworkCase;
}){
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const router=useRouter();
  if(latest?.decision===null)return <p>طلب تمديد قيد مراجعة المدرس</p>;
  return <details className="my-2">
    <summary className="min-h-11 cursor-pointer font-semibold">
      {review?review.title+" · "+review.learner:(submitted?"طلب تمديد وإعادة التسليم":"طلب تمديد موعد التسليم")}
    </summary>
    {review&&<p>{review.body} · الموعد الأصلي {review.due} · {review.submitted?"سبق التسليم":"لم يتم التسليم"}</p>}
    {latest&&<p>{latest.decision?"تمت الموافقة حتى "+latest.until_day:"لم تتم الموافقة"} · {latest.reply}</p>}
    <form className="grid gap-2 py-2" onSubmit={async event=>{
      event.preventDefault();
      if(busy)return;
      const form=event.currentTarget;
      const fields=new FormData(form);
      setBusy(true);
      try{
        const db=createClient();
        const result=review?await db.rpc("review_homework_exception",{
          p_id:review.id,p_accept:fields.get("decision")==="approve",p_until:fields.get("until")||null,p_reply:fields.get("reason")
        }):await db.rpc("request_homework_exception",{p_task:task,p_student:student,p_body:fields.get("reason")});
        if(result.error||result.data!==true)throw Error();
        form.reset();
        setNotice("تم تسجيل الإجراء.");
        router.refresh();
      }catch{setNotice("تعذّر تنفيذ الطلب. راجع الصلاحية والمهلة وحالة التسليم.");}
      finally{setBusy(false);}
    }}>
      {review&&<>
        <label>القرار<select className="field" name="decision" required defaultValue="">
          <option value="" disabled>اختر القرار</option><option value="approve">موافقة</option><option value="reject">رفض</option>
        </select></label>
        <label>موعد لاحق عند الموافقة بتوقيت القاهرة<input type="date" className="field" name="until"/></label>
      </>}
      <label>{review?"سبب القرار":"سبب طلب التمديد"}<textarea className="field" name="reason" minLength={3} maxLength={500} required/></label>
      <button className="min-h-11 rounded-lg border border-border" disabled={busy}>{review?"تسجيل قرار التمديد":"إرسال للمدرس"}</button>
      <p role="status">{notice}</p>
    </form>
  </details>;
}

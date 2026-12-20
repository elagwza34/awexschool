"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Draft = {answer:string; revision:number};

async function draft(assignment:string,answer:string|null,revision:number):Promise<Draft|null> {
  try {
    const {data,error}=await createClient().rpc("student_homework_draft",{
      p_assignment:assignment,p_answer:answer,p_revision:revision,
    });
    if (error || typeof data?.answer!=="string" || !Number.isInteger(data.revision)) return null;
    return data;
  } catch { return null; }
}

export function StudentAnswer({assignment}:{assignment:string}) {
  const input=useRef<HTMLTextAreaElement>(null);
  const [notice,setNotice]=useState("جارٍ تحميل المسودة…");
  const [loading,setLoading]=useState(true);
  const [retry,setRetry]=useState(0);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const field=input.current;
    if(!field) return;
    let active=true, writing=false;
    let last:Draft|null=null;
    let timer:ReturnType<typeof setTimeout>;
    async function save() {
      if(!active||!field||writing||!last||last.answer===field.value) return;
      writing=true;
      setNotice("جارٍ حفظ المسودة…");
      const result=await draft(assignment,field.value,last.revision);
      if(!active) return;
      writing=false;
      if(!result) {
        setNotice("لم يُحفظ التعديل. احتفظ بإجابتك وتحقق من النسخة قبل التسليم.");
        setFailed(true);
        return;
      }
      last=result;
      if(field.value!==result.answer) schedule();
      else setNotice("حُفظت المسودة. يلزم الضغط على تسليم الواجب لإرسالها.");
    }
    function schedule() {
      clearTimeout(timer);
      if (!last || !field) return;
      if (field.value===last.answer&&!writing) {
        setNotice(last.revision?"المسودة محفوظة":"");
        return;
      }
      setNotice("تعديلات لم تُحفظ بعد");
      timer=setTimeout(save,800);
    }
    void draft(assignment,null,0).then(data=>{
      if(!active) return;
      if(!data){
        setFailed(true);
        setNotice("تعذّر تحميل المسودة. يمكنك كتابة الإجابة وتسليمها مباشرة.");
      } else if(retry && field.value!==data.answer) {
        setNotice("محتوى الإجابة مختلف عن النسخة المحفوظة. راجع إجابتك قبل التسليم.");
      } else {
        last=data;
        field.value=data.answer;
        setNotice(data.revision?"المسودة محفوظة ولم تُسلّم بعد.":"سيتم حفظ المسودة تلقائيًا.");
        field.addEventListener("input",schedule);
      }
      setLoading(false);
    });
    return ()=>{active=false;clearTimeout(timer);field.removeEventListener("input",schedule);};
  },[assignment,retry]);
  return <>
    <label className="grid gap-2 text-sm font-semibold">الإجابة
      <textarea ref={input} readOnly={loading} className="field min-h-24 py-2" name="response" maxLength={10000} required/>
    </label>
    <p className="text-sm" role="status">{notice}</p>
    {failed&&<button type="button" className="min-h-11 underline" onClick={()=>{
      setFailed(false);setLoading(true);setRetry(n=>n+1);
    }}>التحقق من المسودة</button>}
  </>;
}

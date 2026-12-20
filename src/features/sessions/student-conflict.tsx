"use client";

import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";
import {useRouter} from "next/navigation";

export function StudentConflict({first,second}:{first:string;second:string}){
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  return <div>
    <button className="min-h-11 underline" type="button" disabled={busy} onClick={async()=>{
      setBusy(true);
      try{
        const result=await createClient().rpc("student_schedule_conflict",{p_first:first,p_second:second});
        if(!result.error&&result.data){
          router.push("/student/support?ticket="+encodeURIComponent(result.data));
          return;
        }
        setStatus("تعذر تسجيل التعارض. راجع الموعدين وأهلية الحضور.");
      }catch{setStatus("تعذر الاتصال. أعد المحاولة.");}
      finally{setBusy(false);}
    }}>طلب معالجة التعارض</button>
    <p role="status">{status}</p>
  </div>;
}

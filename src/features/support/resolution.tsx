"use client";
import {useEffect,useState,type FormEvent} from "react";
import {createClient} from "@/lib/supabase/browser";

export function Resolution({ticket}:{ticket:string}){
  const [active,setActive]=useState(false);
  const [failed,setFailed]=useState(false);
  const [pending,setPending]=useState(false);
  useEffect(()=>{
    let current=true;
    void createClient().rpc("resolution_available",{p_ticket:ticket}).then(({data})=>{if(current)setActive(data===true);});
    return ()=>{current=false;};
  },[ticket]);
  async function respond(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending) return;
    const form=new FormData(event.currentTarget);
    const confirm=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if(!confirm) return;
    setPending(true);
    const {data}=await createClient().rpc("respond_resolution",{p_ticket:ticket,p_confirm:confirm==="yes",
      p_rating:confirm==="yes"&&form.get("rating")?Number(form.get("rating")):null});
    if(data===true) window.location.reload();
    else {setFailed(true);setPending(false);}
  }
  if(!active) return <p>طلب الدعم مغلق ولا يمكن الرد عليه.</p>;
  return <form onSubmit={respond} className="grid gap-2 border-t pt-4">
    <label>تقييم اختياري عند تأكيد الحل<select name="rating" className="field">
      <option value="">دون تقييم</option>{[1,2,3,4,5].map(i=><option key={i}>{i}</option>)}
    </select></label>
    <button type="submit" value="yes" disabled={pending} className="min-h-11 underline">تأكيد الحل والإغلاق</button>
    <button type="submit" value="no" disabled={pending} className="min-h-11 underline">المشكلة مستمرة · إعادة الفتح</button>
    {failed&&<p role="alert">تعذر تسجيل القرار. راجع حالة الطلب والمهلة.</p>}
  </form>;
}

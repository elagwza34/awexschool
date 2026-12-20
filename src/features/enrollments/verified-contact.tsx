"use client";

import {useState} from "react";
import {createClient} from "@/lib/supabase/browser";
import {useRouter} from "next/navigation";

export function VerifiedContact({id,email,phone}:{id:string;email?:string;phone?:string}){
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const router=useRouter();
 async function verify(action:"email"|"phone"|"check"|"otp",code?:string){
  const db=createClient();
  setBusy(true);
  try{
   if(action==="check"){
    const result=await db.rpc("confirm_learner_contacts",{p_request:id});
    if(result.data===true){setMessage("تم التحقق.");router.refresh();}
    else setMessage("لم يتم تأكيد جميع القنوات المطلوبة في حسابك بعد.");
    return;
   }
   const result=action==="otp"?await db.auth.verifyOtp({type:"phone_change",phone:phone!,token:code!}):
    await db.auth.updateUser(action==="email"?{email}:{phone});
   setMessage(result.error?"تعذر التحقق. راجع القناة أو تواصل مع الدعم.":action==="otp"?"تم تأكيد الرقم. اضغط فحص التحقق.":"راجع رسائل التأكيد وأكمل التحقق.");
  }finally{setBusy(false);}
 }
 return <div className="grid gap-2">
  {email&&<button disabled={busy} className="min-h-11 underline" onClick={()=>verify("email")}>طلب تغيير البريد عبر نظام المصادقة</button>}
  {phone&&<>
   <button disabled={busy} className="min-h-11 underline" onClick={()=>verify("phone")}>إرسال رمز الهاتف</button>
   <form action={form=>verify("otp",String(form.get("code")))}>
    <label>رمز الهاتف<input className="field" name="code" autoComplete="one-time-code" inputMode="numeric" required/></label>
    <button disabled={busy} className="min-h-11 underline">تأكيد الرمز</button>
   </form>
  </>}
  <button disabled={busy} className="min-h-11 underline" onClick={()=>verify("check")}>فحص التحقق</button>
  <p role="status">{message}</p>
 </div>;
}

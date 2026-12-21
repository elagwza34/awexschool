"use client";
import {useActionState,type ReactNode} from "react";
import {recordIntake} from "./intake-review";

export function IntakeForm({kind,id,children,label}:{kind:string;id:string;children:ReactNode;label:string}){
  const [message,submit,busy]=useActionState(async(previous:string,form:FormData)=>{
    if(kind==="identity"){
      let size=0;
      for(const value of form.values())if(value instanceof File)size+=value.size;
      if(size>5*1024*1024)return "إجمالي المستندات أكبر من ٥ ميجابايت. قلّل حجم الملفات ثم أعد الإرسال.";
    }
    try{return await recordIntake(previous,form);}
    catch{return "تعذّر تأكيد الحفظ. راجع اتصالك وحدّث الصفحة قبل إعادة المحاولة.";}
  },"");
  if(kind==="verified"&&message==="تم تفعيل حساب المدرس.")return <p role="status">{message}</p>;
  const success=message==="تم الحفظ.";
  if(kind==="identity"&&success)return <p role="status">تم استلام مستنداتك. في انتظار القبول النهائي من الإدارة.</p>;
  return <form action={submit} className="grid min-w-0 gap-3" onReset={e=>e.preventDefault()}>
    <input type="hidden" name="reference" value={id}/><input type="hidden" name="kind" value={kind}/>
    {children}
    <button disabled={busy} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">{busy?"جارٍ الحفظ…":label}</button>
    {!busy&&message&&<p role={success?"status":"alert"} className={success?"text-primary":"text-destructive"}>{message}</p>}
  </form>;
}

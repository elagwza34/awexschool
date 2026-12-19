"use client";
import {useActionState,useState,type ReactNode} from "react";
import {processReview,revealInstruction} from "./review-actions";

export function ReviewForm({mode,id="",label,children}:{mode:string;id?:string;label:string;children?:ReactNode}){
 const [status,submit,pending]=useActionState(processReview,"");
 const decision=mode.endsWith("-review");
 return <details className="break-words"><summary className="min-h-11 cursor-pointer py-3 font-semibold">{label}</summary>
 <form action={submit} className="grid gap-3">
  <input type="hidden" name="mode" value={mode}/><input type="hidden" name="id" value={id}/>
  {children}
  {decision&&<><label>سبب القرار دون بيانات حساسة<textarea className="field" name="reason" required maxLength={500}/></label>
    <label>القرار<select className="field" name="decision" required defaultValue=""><option value="">اختر القرار</option>
    <option value="yes">اعتماد</option><option value="no">رفض</option></select></label></>}
  <button disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">{pending?"جارٍ الحفظ…":"حفظ الطلب"}</button>
  {status&&<p role="status">{status==="saved"?"تم الحفظ.":status==="invalid"?"راجع الحقول والتوقيت.":status==="unavailable"?"الخدمة غير مهيأة.":"لم يتم الحفظ. راجع الصلاحيات وحالة الطلب والتحقق بخطوتين."}</p>}
 </form></details>;
}

export function TransferInstruction({payout}:{payout:string}){
 const [value,setValue]=useState("");
 return <div className="break-all"><button className="min-h-11 underline" onClick={async()=>{
   if(value){setValue("");return;}
   const data=await revealInstruction(payout);
   setValue(data?data.channel+" · "+data.value:"لا توجد تعليمات متاحة لهذه الجلسة. راجع التفويض والتحقق ولا تنفذ التحويل قبل المطابقة.");
   setTimeout(()=>setValue(""),30000);
 }}>{value?"إخفاء":"عرض تعليمات الصرف المسجلة لمدة ٣٠ ثانية"}</button>
 {value&&<p role="status"><bdi>{value}</bdi></p>}</div>;
}

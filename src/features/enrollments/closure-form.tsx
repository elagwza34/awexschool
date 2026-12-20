"use client";
import {useActionState} from "react";
import {saveOperation} from "@/features/teachers/operation-actions";

export function ClosureForm({id,mode}:{id?:string;mode:"close"|"verify"|"finish"}){
 const [message,submit,busy]=useActionState(saveOperation,"");
 return <form className="grid gap-3" action={submit}>
  <input name="academic" type="hidden" value={mode}/>
  <input name="id" type="hidden" value={id??""}/>
  {mode==="verify"&&<>
   <label>مرجع تحقق الهوية عند الموافقة<input name="identity" className="field" maxLength={120}/></label>
   <label>مرجع مراجعة الاحتفاظ بالسجلات<input name="retention" className="field" maxLength={120}/></label>
   <p>استخدم مراجع الإجراءات الموثقة فقط. لا تدخل مستندات هوية أو رموز تحقق.</p>
  </>}
  {mode!=="finish"?<label>السبب<textarea name="body" className="field" required minLength={3} maxLength={500}/></label>:
   <label><input type="checkbox" required/> أؤكد إنهاء الوصول وتسجيل الخروج من الأجهزة مع حفظ السجلات المطلوبة.</label>}
  {mode==="verify"?<div className="flex gap-6">
    <button className="min-h-11 underline" disabled={busy} name="verdict" value="yes">اعتماد بعد التحقق</button>
    <button className="min-h-11 underline" disabled={busy} name="verdict" value="no">رفض</button>
  </div>:<button className="min-h-11 underline" disabled={busy}>{mode==="close"?"طلب مراجعة الإغلاق":"تأكيد إغلاق الحساب"}</button>}
  <p role="status">{message==="saved"?"تم الحفظ":message==="failed"?"تعذر التنفيذ. راجع الالتزامات وبيانات الطلب.":message==="logout"?"تم تعليق الوصول وتعذر تأكيد إنهاء جميع الجلسات. تواصل مع الدعم.":""}</p>
 </form>;
}

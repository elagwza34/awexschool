"use client";

import { useActionState, useState } from "react";
import { reviewMessage, type ReviewResult } from "./review-actions";

export function ReviewForm({id, file}:{id?:string;file?:boolean}) {
  const [state, submit, busy] = useActionState<ReviewResult, FormData>(reviewMessage, {note:""});
  const [checked,setChecked] = useState<string>();
  const [warning,setWarning] = useState("");
  async function inspect(form: HTMLFormElement | null) {
    if (!form || !form.reportValidity()) return;
    setChecked(undefined);
    setWarning("جارٍ فحص نوع الملف…");
    try {
      const response=await fetch("/api/held-file",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,reason:new FormData(form).get("reason")}),
      });
      const name=response.headers.get("content-disposition")?.match(/filename=(review\.(?:pdf|png|jpg|ogg|webm))$/)?.[1];
      if(!response.ok || !name) throw new Error();
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement("a");
      link.href=url;
      link.download=name;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setChecked(id);
      setWarning("راجِع محتوى الملف بأمان قبل السماح. فحص النوع لا يكشف البرمجيات الضارة.");
    } catch { setWarning("تعذر فحص المرفق. يظل محجوبًا."); }
  }
  return <form action={submit} className="grid gap-3 py-3">
    {id ? <input type="hidden" name="id" value={id}/> :
      <label>معرّف مسؤول آخر<input className="field" name="id" required dir="ltr"/></label>}
    {state.id===id && state.content && <blockquote className="break-words rounded border p-3" dir="auto">{state.content}</blockquote>}
    {file && <p role="status">{warning || "المرفق محجوب. لا يتاح تمريره قبل فحص الملف."}</p>}
    <label>سبب الإجراء<textarea required className="field" name="reason" maxLength={500}/></label>
    <fieldset disabled={busy} className="flex flex-wrap gap-4">
      {!id ? <>
        <button className="min-h-11 underline" name="action" value="grant">تفويض المراجعة</button>
        <button className="min-h-11 underline" name="action" value="revoke">سحب التفويض</button>
      </> : state.content && state.id===id ? <>
        {!file && <button className="min-h-11 underline" name="action" value="allow">السماح بالنص</button>}
        {file && <button type="button" className="min-h-11 underline" onClick={e=>void inspect(e.currentTarget.form)}>تسجيل الاطلاع وتنزيل المرفق للفحص</button>}
        {file && checked===id && <button className="min-h-11 underline" name="action" value="allow">راجعت النص والمرفق وأوافق على النشر</button>}
        <button className="min-h-11 underline" name="action" value="reject">رفض النشر</button>
      </> : <button className="min-h-11 underline" name="action" value="read">تسجيل الاطلاع وعرض النص</button>}
    </fieldset>
    <p role="status">{state.note}</p>
  </form>;
}

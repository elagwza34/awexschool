"use client";

import { useState } from "react";
import { educationalNamePattern } from "./educational-name-validation";

export function EducationalName() {
  const [invalid,setInvalid]=useState(false);
  return <>
    <label>الاسم التعليمي الجديد (اختياري)
      <input className="field" name="educationalName" minLength={2} maxLength={100}
        pattern={educationalNamePattern}
        aria-invalid={invalid} aria-describedby={invalid?"educational-name-error":undefined}
        onInvalid={()=>setInvalid(true)} onChange={()=>setInvalid(false)} />
    </label>
    {invalid && <p id="educational-name-error" role="alert">اكتب اسم المدرس من حرفين على الأقل أو اترك الحقل فارغًا.</p>}
    <button type="reset" className="min-h-11 rounded-lg border" onClick={()=>setInvalid(false)}>إلغاء التعديلات</button>
  </>;
}

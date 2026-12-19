"use client";

import { useActionState, type ReactNode } from "react";
import { signUpTeacherApplicant } from "@/features/teachers/teacher-applicant-signup";
import { signUp } from "./account-actions";
import { useAuthField } from "./auth-draft";
import { EmailField, RegistrationPhoneField } from "./form-controls";

export function RegistrationForm({children}: {children: ReactNode}) {
  const kind = useAuthField("register", "kind");
  const name = useAuthField("register", "name");
  const [message, apply, pending] = useActionState(signUpTeacherApplicant, "");
  const teacher = kind.value === "teacher_applicant";
  return <form action={teacher ? apply : signUp} className="grid gap-4">
    <label className="grid gap-2 text-sm font-semibold">نوع الحساب
      <select {...kind} className="field" name="kind" required disabled={pending}>
        <option value="" disabled>اختر نوع الحساب</option>
        <option value="student">طالب</option>
        <option value="parent">ولي أمر</option>
        <option value="teacher_applicant">مدرس</option>
      </select>
    </label>
    <label className="grid gap-2 text-sm font-semibold">الاسم الكامل
      <input {...name} className="field" name="name" autoComplete="name" minLength={2} maxLength={100} required />
    </label>
    <EmailField screen="register" />
    <fieldset hidden={teacher} disabled={teacher}><RegistrationPhoneField /></fieldset>
    {children}
    {teacher && message && <p role="alert" className="text-sm text-destructive">{message}</p>}
  </form>;
}

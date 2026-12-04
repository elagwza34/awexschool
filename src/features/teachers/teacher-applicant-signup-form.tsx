"use client";

import { useActionState } from "react";
import { EmailField } from "@/features/auth/auth-card";
import { AuthSubmit, PasswordField } from "@/features/auth/form-controls";
import { signUpTeacherApplicant } from "./teacher-applicant-signup";

export function TeacherApplicantSignupForm() {
  const [message, submit] = useActionState(signUpTeacherApplicant, "");
  return <form action={submit} className="grid gap-4">
    <label className="grid gap-2 text-sm font-semibold">الاسم الكامل
      <input className="field" name="name" autoComplete="name" minLength={2} maxLength={100} required />
    </label>
    <EmailField />
    <PasswordField fresh />
    <PasswordField name="confirmPassword" label="تأكيد كلمة المرور" fresh />
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
    <AuthSubmit>إنشاء حساب متقدم وتأكيد البريد</AuthSubmit>
  </form>;
}

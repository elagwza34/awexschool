"use client";

import { useActionState, type ReactNode } from "react";
import { AuthSubmit } from "@/features/auth/form-controls";
import { resendTeacherApplicationOtp, submitTeacherApplication, verifyTeacherApplicationOtp } from "./application-actions";

export function LiveApplicationForm({ children }: { children: ReactNode }) {
  const [error, submit] = useActionState(submitTeacherApplication, "");
  return <form action={submit} className="grid gap-6">
    {children}
    {error && <p role="alert" className="rounded-lg border p-3 text-sm text-destructive">{error}</p>}
    <AuthSubmit>إرسال كود التحقق</AuthSubmit>
  </form>;
}

export function TeacherApplicationOtpForm({ deliveryFailed }: { deliveryFailed: boolean }) {
  const [result, verify] = useActionState(verifyTeacherApplicationOtp, { message: "" });
  const [resendMessage, resend] = useActionState(resendTeacherApplicationOtp, "");
  if (result.reference) return <div role="status" className="grid gap-2">
    <p>{result.message}</p>
    <p>رقم المتابعة <bdi className="break-all">{result.reference}</bdi></p>
  </div>;
  return <div className="grid gap-4">
    <p className="text-sm leading-7">
      {deliveryFailed ? "تعذّر تأكيد إرسال الكود. راجع بريدك أو اطلب كودًا جديدًا بعد دقيقة." : "اكتب الكود المرسل إلى بريدك الإلكتروني لإرسال طلبك للمراجعة."}
    </p>
    <form action={verify} className="grid gap-4">
      <label className="grid gap-2 text-sm font-semibold">كود التحقق
        <input className="field" type="text" dir="ltr" name="code" inputMode="numeric"
          autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
      </label>
      <AuthSubmit>تأكيد وإرسال الطلب</AuthSubmit>
    </form>
    {result.message && <p role="alert" className="text-sm text-destructive">{result.message}</p>}
    <form action={resend}><AuthSubmit>إعادة إرسال الكود</AuthSubmit></form>
    {resendMessage && <p role="status" className="text-sm">{resendMessage}</p>}
  </div>;
}

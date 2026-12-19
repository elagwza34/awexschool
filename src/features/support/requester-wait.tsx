"use client";

import { useActionState } from "react";
import { createClient } from "@/lib/supabase/browser";

export function RequesterWait({ ticket }: { ticket: string }) {
  const [message, submit, pending] = useActionState(async (_: string, data: FormData) => {
    const { data: saved, error } = await createClient().rpc("await_requester", {
      p_ticket: ticket, p_reason: data.get("reason"),
    });
    return !error && saved ? "توقفت مهلة الحل حتى يرد مقدم الطلب."
      : "تعذر إيقاف المهلة. تأكد من الإسناد وإرسال طلب المعلومات وتفعيل تقويم القسم.";
  }, "");
  return <details className="p-3">
    <summary>انتظار معلومات ضرورية من مقدم الطلب</summary>
    <form action={submit} className="grid gap-2">
      <label>سبب انتظار الرد بعد إرسال الاستفسار<textarea className="field" required name="reason" maxLength={500} /></label>
      <button className="min-h-11 underline" disabled={pending}>تسجيل الانتظار</button>
      <p role="status">{message}</p>
    </form>
  </details>;
}

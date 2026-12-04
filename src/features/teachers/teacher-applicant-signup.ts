"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requestEmailSignup, validRegistrationEmail, validRegistrationPassword } from "@/features/auth/registration";
import { rememberApplicantSignup } from "@/features/auth/signup-continuation";
import { authConfig, ownerClient, sessionClient } from "@/lib/supabase/server";
import { verifyTeacherCaptcha } from "./teacher-intake-security";

export async function signUpTeacherApplicant(_previous: string, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!validRegistrationEmail(email) || name.length < 2 || name.length > 100 || !validRegistrationPassword(password) ||
      password !== form.get("confirmPassword") || email === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase()) {
    return "راجع الاسم والبريد وكلمتي المرور.";
  }

  const client = await sessionClient(true);
  const config = authConfig();
  const owner = ownerClient();
  const origin = process.env.LIVESCHOOL_WEB_ORIGIN;
  if (!client || !config || !owner || !origin) return "تسجيل المتقدمين غير متاح حاليًا.";
  if (!await verifyTeacherCaptcha(form.get("captchaToken"), "teacher_apply")) return "تعذّر التحقق الأمني. حاول مرة تانية.";

  const settings = await fetch(new URL("/auth/v1/settings", config.url), {
    headers: { apikey: config.key }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  }).then((response) => response.ok ? response.json() : null).catch(() => null);
  if (settings?.mailer_autoconfirm !== false) return "تأكيد البريد الإلكتروني غير متاح حاليًا.";

  const admission = randomUUID();
  const digest = createHash("sha256").update(admission).digest("hex");
  const reserved = await owner.rpc("reserve_teacher_applicant_signup", { p_email: email, p_digest: digest });
  if (reserved.error || reserved.data !== true) return "تعذّر بدء التسجيل. جرّب مرة تانية بعد قليل.";

  await requestEmailSignup(client, email, password, origin, {
    display_name: name, account_kind: "teacher_applicant", teacher_applicant_admission: admission,
  });
  // Existing accounts and newly requested confirmations get the same response.
  await rememberApplicantSignup();
  redirect("/teachers/apply?message=confirm");
}

"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requestEmailSignup, validRegistrationEmail, validRegistrationPassword } from "@/features/auth/registration";
import { signupDelivery, writeSignupVerification } from "@/features/auth/signup-verification";
import { authConfig, ownerClient, sessionClient } from "@/lib/supabase/server";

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

  const admission = randomUUID();
  const digest = createHash("sha256").update(admission).digest("hex");
  const reserved = await owner.rpc("reserve_teacher_applicant_signup", { p_email: email, p_digest: digest });
  if (reserved.error || reserved.data !== true) return "تعذّر بدء التسجيل. جرّب مرة تانية بعد قليل.";

  const settings = await fetch(new URL("/auth/v1/settings", config.url), {
    headers: { apikey: config.key }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  }).then((response) => response.ok ? response.json() : null).catch(() => null);
  if (settings?.mailer_autoconfirm !== false) return "تأكيد البريد الإلكتروني غير متاح حاليًا.";

  const delivery = await signupDelivery(email, "signup");
  if (!delivery) return "تعذّر طلب رسالة التفعيل. حاول مرة تانية بعد قليل.";
  if (!delivery.allowed) return "انتظر قبل طلب رسالة جديدة أو ارجع لشاشة التفعيل.";
  const { error } = await requestEmailSignup(client, email, password, origin, {
    display_name: name, account_kind: "teacher_applicant", teacher_applicant_admission: admission,
  });
  // Keep existing accounts indistinguishable from accepted signup requests.
  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
    console.warn("Teacher signup request failed", { code: error.code, status: error.status });
    if (error.status === 429 || error.code === "over_email_send_rate_limit") {
      return "طلبات الإرسال كتير حاليًا. انتظر شوية قبل المحاولة تاني، وراجع آخر رسالة وصلتك.";
    }
    return "تعذّر طلب رسالة التفعيل. راجع البريد الإلكتروني وحاول مرة تانية بعد قليل.";
  }
  await writeSignupVerification(email, delivery.retryAt, true);
  redirect("/register?message=confirm");
}

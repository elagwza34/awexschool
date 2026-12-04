import "server-only";

import { createHmac, randomInt } from "node:crypto";
import { cookies } from "next/headers";

const cookieName = "liveschool-teacher-application";
const challengeIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function teacherOtpConfig() {
  const secret = process.env.TEACHER_APPLICATION_OTP_SECRET?.trim();
  const apiKey = process.env.TEACHER_APPLICATION_RESEND_API_KEY?.trim();
  const from = process.env.TEACHER_APPLICATION_OTP_FROM?.trim();
  return secret && secret.length >= 32 && apiKey && from ? { secret, apiKey, from } : null;
}

export async function readTeacherOtpChallenge() {
  const value = (await cookies()).get(cookieName)?.value;
  return value && challengeIdPattern.test(value) ? value : null;
}

export async function rememberTeacherOtpChallenge(id: string) {
  (await cookies()).set(cookieName, id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 20 * 60,
  });
}

export async function clearTeacherOtpChallenge() {
  (await cookies()).delete(cookieName);
}

type Configuration = NonNullable<ReturnType<typeof teacherOtpConfig>>;

export function teacherOtpDigest(secret: string, id: string, code: string) {
  return createHmac("sha256", secret).update(`liveschool-teacher-application:${id}:${code}`).digest("hex");
}

export function createTeacherOtp(secret: string, id: string) {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  return { code, digest: teacherOtpDigest(secret, id, code) };
}

export async function sendTeacherOtp(config: Configuration, email: string, code: string, deliveryId: string) {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": deliveryId,
      },
      body: JSON.stringify({
        from: config.from, to: [email], subject: "كود تأكيد طلب التدريس | LiveSchool",
        text: `كود تأكيد طلب التدريس: ${code}\nالكود صالح لمدة ١٠ دقائق. إذا لم ترسل طلبًا، تجاهل هذه الرسالة.`,
      }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

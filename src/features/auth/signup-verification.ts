import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

const cookieName = "liveschool-signup-verification";
const lifetime = 24 * 60 * 60;
export const signupResendCooldown = 60_000;

type SignupVerification = { email: string; resendAt: number; expiresAt: number; applicant?: boolean };

function encryptionKey() {
  const secret = process.env.LIVESCHOOL_SIGNUP_VERIFICATION_SECRET || process.env.SUPABASE_SECRET_KEY;
  return secret && createHash("sha256").update("liveschool-signup-verification:").update(secret).digest();
}

export async function readSignupVerification(): Promise<(SignupVerification & { waitMs: number }) | null> {
  const value = (await cookies()).get(cookieName)?.value;
  const key = encryptionKey();
  if (!value || !key) return null;
  try {
    const bytes = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const context: SignupVerification = JSON.parse(Buffer.concat([
      decipher.update(bytes.subarray(28)), decipher.final(),
    ]).toString("utf8"));
    const now = Date.now();
    if (context.expiresAt <= now) return null;
    return { ...context, waitMs: Math.max(0, context.resendAt - now) };
  } catch {
    return null;
  }
}

export async function writeSignupVerification(email: string, resendAt: number, applicant = false) {
  const key = encryptionKey();
  if (!key) return;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const context: SignupVerification = { email, resendAt, applicant, expiresAt: Date.now() + lifetime * 1000 };
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(context)), cipher.final()]);
  (await cookies()).set(cookieName, Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url"), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: lifetime,
  });
}

export async function clearSignupVerification() {
  (await cookies()).delete(cookieName);
}

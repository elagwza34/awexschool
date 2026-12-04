import type { SupabaseClient } from "@supabase/supabase-js";

export type Registration = {
  displayName: string;
  email: string;
  password: string;
  kind: "student" | "parent";
  phone: string;
};

export const validRegistrationEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const validRegistrationPassword = (password: string) => password.length >= 12 && Buffer.byteLength(password) <= 72;

export function requestEmailSignup(
  client: SupabaseClient, email: string, password: string, origin: string, data: Record<string, string>,
) {
  return client.auth.signUp({
    email, password,
    options: { emailRedirectTo: new URL("/account/callback", origin).toString(), data },
  });
}

export const registrationPhoneError = "اكتب رقم هاتف صحيح يحتوي على ٨ إلى ١٥ رقمًا.";
export const registrationPhonePattern = String.raw`\+?\d(?:[\s\-\(\)]*\d){7,14}`;
const phonePattern = new RegExp(`^(?:${registrationPhonePattern})$`);

export function validRegistrationPhone(value: string) {
  const phone = value.trim();
  return phone.length <= 25 && phonePattern.test(phone);
}

export function readRegistration(form: FormData): Registration | null {
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const displayName = field("name");
  const email = field("email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const kind = field("kind");
  const phone = field("phone");
  if (displayName.length < 2 || displayName.length > 100 || !validRegistrationEmail(email) ||
      !validRegistrationPassword(password) || password !== String(form.get("confirmPassword") ?? "") ||
      !validRegistrationPhone(phone) || (kind !== "student" && kind !== "parent")) return null;
  return { displayName, email, password, kind, phone };
}

export function signupMetadata(registration: Registration) {
  return {
    display_name: registration.displayName,
    account_kind: registration.kind,
    contact_phone: registration.phone,
  };
}

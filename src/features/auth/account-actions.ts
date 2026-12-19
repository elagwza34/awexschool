"use server";

import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { authConfig, getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { socialChannels, validSocialUrl, type SocialLinksConfig } from "./social-links";
import { readRegistration, requestEmailSignup, signupMetadata, validRegistrationPhone } from "./registration";
import { mutationOutcome } from "@/shared/utils/mutation-result";
import { safeLoginNextPath } from "./auth-redirect";
import { confirmedSignupDestination } from "./signup-continuation";
import { clearSignupVerification, readSignupVerification, signupDelivery, writeSignupVerification } from "./signup-verification";

const managedRoles = new Set(["student", "parent", "support", "customer_service", "manager", "admin"]);
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const validEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password: string) => password.length >= 12 && Buffer.byteLength(password) <= 72;

export async function signIn(form: FormData) {
  const client = await sessionClient(true);
  if (!client) redirect("/login?message=unavailable");
  const requested = text(form, "next");
  const next = safeLoginNextPath(requested);
  const email = text(form, "email").toLowerCase();
  const result = await client.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (result.error?.code === "email_not_confirmed" && validEmail(email)) {
    const context = await readSignupVerification();
    // Signing in does not send a new code. Preserve any existing cooldown.
    if (context?.email !== email) await writeSignupVerification(email, Date.now());
    redirect("/register?message=code");
  }
  redirect(result.error ? `/login?message=login&next=${encodeURIComponent(next)}` : next);
}

export async function signUp(form: FormData) {
  if (!validRegistrationPhone(text(form, "phone"))) redirect("/register?message=phone");
  const client = await sessionClient(true);
  const origin = process.env.LIVESCHOOL_WEB_ORIGIN;
  if (!client || !origin) redirect("/register?message=unavailable");
  const registration = readRegistration(form);
  if (!registration) redirect("/register?message=invalid");
  const { email, password } = registration;
  const delivery = await signupDelivery(email, "signup");
  if (!delivery) redirect("/register?message=unavailable");
  if (!delivery.allowed) redirect("/register?message=wait");
  const { data, error } = await requestEmailSignup(client, email, password, origin, signupMetadata(registration));
  if (error) {
    console.warn("Signup request failed", { code: error.code, status: error.status });
    redirect(error.status === 429 ? "/register?message=wait" : "/register?message=signup");
  }
  if (data.session) redirect("/account?from=login");
  await writeSignupVerification(email, delivery.retryAt);
  redirect("/register?message=confirm");
}

export async function resendSignupCode() {
  const client = await sessionClient(true);
  const origin = process.env.LIVESCHOOL_WEB_ORIGIN;
  const context = await readSignupVerification();
  if (!context) redirect("/register?message=code");
  if (!client || !origin) redirect("/register?message=code-failed");
  if (context.resendAt > Date.now()) redirect("/register?message=code-wait");
  const { email } = context;
  const delivery = await signupDelivery(email, "resend");
  if (!delivery) redirect("/register?message=code-failed");
  await writeSignupVerification(email, delivery.retryAt, context.applicant);
  if (!delivery.allowed) redirect("/register?message=code-wait");
  const { error } = await client.auth.resend({
    type: "signup", email,
    options: { emailRedirectTo: new URL("/account/callback", origin).toString() },
  });
  if (error) {
    console.warn("Signup resend failed", { code: error.code, status: error.status });
    redirect(error.status === 429 ? "/register?message=code-wait" : "/register?message=code-failed");
  }
  redirect("/register?message=resent");
}

export async function verifySignupCode(form: FormData) {
  const client = await sessionClient(true);
  const context = await readSignupVerification();
  if (!context) redirect("/register?message=code");
  const token = text(form, "code");
  if (!client || !/^\d{6,10}$/.test(token)) redirect("/register?message=code-invalid");
  const { error } = await client.auth.verifyOtp({ email: context.email, token, type: "email" });
  if (error) redirect("/register?message=code-invalid");
  await clearSignupVerification();
  redirect(await confirmedSignupDestination(context.applicant));
}

function recoveryClient() {
  const config = authConfig();
  return config && createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requestPasswordCode(form: FormData) {
  const client = recoveryClient();
  const email = text(form, "email").toLowerCase();
  if (!client || !validEmail(email)) redirect("/reset-password?message=invalid");
  await client.auth.resetPasswordForEmail(email);
  redirect("/reset-password?step=code");
}

export async function resetPassword(form: FormData) {
  const client = recoveryClient();
  const email = text(form, "email").toLowerCase();
  const token = text(form, "code");
  const password = String(form.get("password") ?? "");
  if (!client || !validEmail(email) || !/^\d{6,10}$/.test(token) ||
    !validPassword(password) || password !== String(form.get("confirmPassword") ?? "")) {
    redirect("/reset-password?step=code&message=invalid");
  }
  const { error } = await client.auth.verifyOtp({ email, token, type: "recovery" });
  if (error) redirect("/reset-password?step=code&message=code");
  const changed = await client.auth.updateUser({ password });
  if (changed.error) redirect("/reset-password?message=failed");
  const revoked = await client.auth.signOut({ scope: "global" });
  redirect(revoked.error ? "/login?message=revoke" : "/login?message=reset");
}

export async function signOut() {
  const client = await sessionClient(true);
  const result = await client?.auth.signOut();
  redirect(result?.error ? "/account?message=signout-failed" : "/account");
}

async function requireOwner() {
  const account = await getAccount();
  // Owner-free: admin is the highest application role.
  if (!account?.roles.includes("admin")) redirect("/account?message=denied");
  const admin = ownerClient();
  if (!admin) redirect("/account?message=denied");
  return admin;
}

export async function addUser(form: FormData) {
  const admin = await requireOwner();
  const role = text(form, "role");
  if (role === "teacher") redirect("/admin/teachers");
  const destination = "/account";
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!managedRoles.has(role) || !validEmail(email) || email === process.env.LIVESCHOOL_OWNER_EMAIL?.toLowerCase() ||
    name.length < 2 || name.length > 100 || !validPassword(password))
    redirect(`${destination}?message=invalid`);
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error || !data.user) redirect(`${destination}?message=add-failed`);
  const assigned = await admin.rpc("assign_created_account_role", { account_id: data.user.id, assigned_role: role });
  if (assigned.error || assigned.data !== true) {
    const cleanup = await admin.auth.admin.deleteUser(data.user.id);
    redirect(`${destination}?message=${cleanup.error ? "cleanup-failed" : "add-failed"}`);
  }
  redirect(`${destination}?message=added`);
}

export async function changeDemoVisibility(form: FormData) {
  const admin = await requireOwner();
  const enabled = text(form, "enabled");
  if (!["true", "false"].includes(enabled) || (enabled === "false" && form.get("confirmed") !== "on"))
    redirect("/account?message=invalid");
  const result = await admin.from("site_settings").update({ demo_enabled: enabled === "true" }).eq("id", true)
    .select("id").maybeSingle();
  redirect(mutationOutcome(result) === "saved" ? "/account?message=saved" : "/account?message=save-failed");
}

async function persistSocialLinks(form: FormData, destination: "/owner" | "/admin/settings") {
  const admin = await requireOwner();
  const links: SocialLinksConfig = {};
  for (const { id } of socialChannels) {
    const value = text(form, id);
    if (!value) continue;
    const href = validSocialUrl(id, value);
    if (!href) redirect(`${destination}?social=invalid#social-links`);
    links[id] = href;
  }
  const result = await admin.from("site_settings").update({ social_links: links }).eq("id", true)
    .select("id").maybeSingle();
  redirect(mutationOutcome(result) === "saved"
    ? `${destination}?social=saved#social-links`
    : `${destination}?social=failed#social-links`);
}

export async function saveSocialLinks(form: FormData) {
  return persistSocialLinks(form, "/admin/settings");
}

export async function saveOwnerSocialLinks(form: FormData) {
  return persistSocialLinks(form, "/owner");
}

export async function removeUser(form: FormData) {
  const admin = await requireOwner();
  const userId = text(form, "userId");
  if (!/^[0-9a-f-]{36}$/i.test(userId) || form.get("confirmed") !== "on")
    redirect("/account?message=invalid");
  const [roles, target] = await Promise.all([
    admin.from("account_roles").select("role_code").eq("user_id", userId),
    admin.auth.admin.getUserById(userId),
  ]);
  if (roles.error || target.error || !target.data.user ||
    roles.data.some(({ role_code }) => role_code === "owner") ||
    target.data.user.email?.toLowerCase() === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase())
    redirect("/account?message=delete-failed");
  const result = await admin.auth.admin.deleteUser(userId);
  redirect(result.error ? "/account?message=delete-failed" : "/account?message=deleted");
}

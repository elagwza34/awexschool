"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const creatableRoles = new Set(["student", "parent", "teacher", "admin"]);
const validEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password: string) => password.length >= 12 && Buffer.byteLength(password) <= 72;

async function requireAdmin() {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) redirect("/account?message=denied");
  const admin = ownerClient();
  if (!admin) redirect("/account?message=denied");
  return { account, admin };
}

async function audit(
  admin: Awaited<ReturnType<typeof ownerClient>>,
  actorId: string,
  accountId: string,
  action: "create" | "deactivate" | "reactivate" | "delete",
  reason?: string,
) {
  if (!admin) return;
  const { error } = await admin
    .from("account_lifecycle_audit")
    .insert({ actor_id: actorId, account_id: accountId, action, reason: reason ?? null });
  if (error) console.error("[Account Lifecycle] audit insert failed:", error.message);
}

// Admin-only creation of a new account with a role. Server-authorized;
// ownerClient is service-role and never reaches the browser.
export async function createUser(form: FormData) {
  const { account, admin } = await requireAdmin();
  const role = text(form, "role");
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const tab = creatableRoles.has(role) ? role : "student";
  const destination = `/admin/people?tab=${tab}`;
  if (
    !creatableRoles.has(role) ||
    !validEmail(email) ||
    email === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase() ||
    name.length < 2 ||
    name.length > 100 ||
    !validPassword(password)
  )
    redirect(`${destination}&message=invalid`);

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error || !data.user) redirect(`${destination}&message=create-failed`);

  const assigned = await admin.rpc("assign_created_account_role", {
    account_id: data.user.id,
    assigned_role: role,
  });
  if (assigned.error || assigned.data !== true) {
    await admin.auth.admin.deleteUser(data.user.id);
    redirect(`${destination}&message=create-failed`);
  }

  await audit(admin, account.user.id, data.user.id, "create");
  revalidatePath("/admin/people");
  redirect(`${destination}&message=created`);
}

// Deactivate (default) or reactivate an account. Deactivation sets the
// authoritative profile status to 'disabled' and bans the user so refresh
// tokens are revoked; reactivation reverses both. Records are preserved.
export async function setAccountStatus(form: FormData) {
  const { account, admin } = await requireAdmin();
  const userId = text(form, "userId");
  const action = text(form, "action");
  const tab = /^[a-z]{3,12}$/.test(text(form, "tab")) ? text(form, "tab") : "student";
  const destination = `/admin/people?tab=${tab}`;
  if (!uuid.test(userId) || !["deactivate", "reactivate"].includes(action))
    redirect(`${destination}&message=invalid`);
  if (userId === account.user.id) redirect(`${destination}&message=self`);

  const [roles, target] = await Promise.all([
    admin.from("account_roles").select("role_code").eq("user_id", userId),
    admin.auth.admin.getUserById(userId),
  ]);
  if (roles.error || target.error || !target.data.user)
    redirect(`${destination}&message=delete-failed`);
  const roleCodes = roles.data.map(({ role_code }) => role_code);
  if (roleCodes.includes("owner") ||
    target.data.user.email?.toLowerCase() === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase())
    redirect(`${destination}&message=delete-failed`);

  const nextStatus = action === "deactivate" ? "disabled" : "active";
  const updated = await admin.from("profiles")
    .update({ status: nextStatus }).eq("user_id", userId).select("user_id").maybeSingle();
  if (updated.error) {
    if (updated.error.code === "23514") redirect(`${destination}&message=last-admin`);
    redirect(`${destination}&message=delete-failed`);
  }
  if (!updated.data) redirect(`${destination}&message=delete-failed`);

  // Revoke sessions on deactivate; restore on reactivate. Status is the
  // authoritative gate, so a ban failure must not block the status change.
  const ban = await admin.auth.admin.updateUserById(userId, {
    ban_duration: action === "deactivate" ? "876000h" : "none",
  } as Parameters<typeof admin.auth.admin.updateUserById>[1]);
  if (ban.error) console.error("[Account Lifecycle] ban update failed:", ban.error.message);

  await audit(admin, account.user.id, userId, action as "deactivate" | "reactivate");
  revalidatePath("/admin/people");
  redirect(`${destination}&message=${action === "deactivate" ? "deactivated" : "reactivated"}`);
}

// Permanent, irreversible deletion. Blocks self-deletion, the retired owner,
// the last active admin (DB trigger), and any RESTRICT/NO ACTION dependents.
export async function deleteUser(form: FormData) {
  const { account, admin } = await requireAdmin();
  const userId = text(form, "userId");
  const tab = /^[a-z]{3,12}$/.test(text(form, "tab")) ? text(form, "tab") : "student";
  const destination = `/admin/people?tab=${tab}`;
  if (!uuid.test(userId) || form.get("confirmed") !== "on" || form.get("confirmName") !== "on")
    redirect(`${destination}&message=invalid`);
  if (userId === account.user.id) redirect(`${destination}&message=self`);

  const [roles, target, blockers] = await Promise.all([
    admin.from("account_roles").select("role_code").eq("user_id", userId),
    admin.auth.admin.getUserById(userId),
    admin.rpc("delete_blockers", { p_user: userId }),
  ]);
  if (roles.error || target.error || !target.data.user || blockers.error)
    redirect(`${destination}&message=delete-failed`);
  const roleCodes = roles.data.map(({ role_code }) => role_code);
  if (roleCodes.includes("owner") ||
    target.data.user.email?.toLowerCase() === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase())
    redirect(`${destination}&message=delete-failed`);
  const blocking = (blockers.data as string[] | null) ?? [];
  if (blocking.length > 0)
    redirect(`${destination}&message=blocked&blocked=${encodeURIComponent(blocking.join(","))}`);

  const result = await admin.auth.admin.deleteUser(userId);
  if (result.error) {
    if (result.error.message?.includes("last active admin")) redirect(`${destination}&message=last-admin`);
    redirect(`${destination}&message=delete-failed`);
  }
  await audit(admin, account.user.id, userId, "delete");
  revalidatePath("/admin/people");
  redirect(`${destination}&message=deleted`);
}
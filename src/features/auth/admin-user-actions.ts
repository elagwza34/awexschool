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
  const exitId = text(form,"exitId");
  if (!uuid.test(userId) || (exitId && (!uuid.test(exitId) || tab !== "parent")) ||
      (!["deactivate", "reactivate"].includes(action) && !(exitId && action==="reject")))
    redirect(`${destination}&message=invalid`);
  if (userId === account.user.id) redirect(`${destination}&message=self`);

  const [roles, target] = await Promise.all([
    admin.from("account_roles").select("role_code").eq("user_id", userId),
    admin.auth.admin.getUserById(userId),
  ]);
  if (roles.error || target.error || !target.data.user)
    redirect(`${destination}&message=delete-failed`);
  const roleCodes = roles.data.map(({ role_code }) => role_code);
  if (target.data.user.app_metadata?.qa_run != null || roleCodes.includes("owner") ||
    target.data.user.email?.toLowerCase() === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase())
    redirect(`${destination}&message=delete-failed`);

  const request = {
    p_actor: account.user.id, p_target: userId, p_action: action, p_request: crypto.randomUUID(),
  };
  const transition = (p_step: string) => exitId
    ? admin.rpc("process_guardian_exit", {
        ...request, p_step, p_id:exitId, p_identity:text(form,"identity"),
        p_settlement:text(form,"settlement"),p_reason:text(form,"reason"),
      })
    : admin.rpc("transition_account", { ...request, p_step });
  let message = "status-unknown";
  try {
    const started = await transition("begin");
    if (started.error?.code === "23514") message = "last-admin";
    else if (started.error) message = "status-unknown";
    else if (action==="reject") message=started.data==="rejected"?"exit-declined":"status-failed";
    else if (started.data === "busy") message = "status-busy";
    else if (started.data !== "pending") message = "status-failed";
    else {
      message = "status-incomplete";
      let acknowledged = false;
      try {
        const result = await admin.auth.admin.updateUserById(userId, {
          ban_duration: action === "deactivate" ? "876000h" : "none",
        });
        acknowledged = !result.error && result.data?.user?.id === userId;
      } catch {
        // A transport error can occur after Auth commits. Keep the profile disabled.
      }
      const finished = await transition(acknowledged ? "verify" : "failed");
      if (finished.error) message = "status-unknown";
      else if (acknowledged && finished.data === "complete") {
        message = action === "deactivate" ? "deactivated" : "reactivated";
      }
    }
  } catch {
    message = "status-unknown";
  }
  revalidatePath("/admin/people");
  redirect(`${destination}&message=${message}`);
}

// Permanent, irreversible deletion. Blocks self-deletion, the retired owner,
// the last active admin (DB trigger), and any RESTRICT/NO ACTION dependents.
export async function deleteUser(form: FormData) {
  const { account, admin } = await requireAdmin();
  const userId = text(form, "userId");
  const tab = /^[a-z]{3,12}$/.test(text(form, "tab")) ? text(form, "tab") : "student";
  const destination = tab === "teacher" ? "/admin/teachers?" : `/admin/people?tab=${tab}&`;
  if (!uuid.test(userId) || form.get("confirmed") !== "on" || form.get("confirmName") !== "on")
    redirect(`${destination}message=invalid`);
  if (userId.toLowerCase() === account.user.id.toLowerCase()) redirect(`${destination}message=self`);

  const [roles, target, blockers] = await Promise.all([
    admin.from("account_roles").select("role_code").eq("user_id", userId),
    admin.auth.admin.getUserById(userId),
    admin.rpc("delete_blockers", { p_user: userId }),
  ]);
  if (roles.error || target.error || !target.data.user || blockers.error)
    redirect(`${destination}message=delete-failed`);
  const roleCodes = roles.data.map(({ role_code }) => role_code);
  if (target.data.user.app_metadata?.qa_run != null || roleCodes.includes("owner") ||
    target.data.user.email?.toLowerCase() === process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase())
    redirect(`${destination}message=delete-failed`);
  if (!Array.isArray(blockers.data)) redirect(`${destination}message=delete-failed`);
  const blocking = blockers.data;
  if (blocking.length > 0)
    redirect(`${destination}message=blocked&blocked=${encodeURIComponent(blocking.join(","))}`);

  if (tab === "teacher" || roleCodes.includes("teacher")) {
    if (tab !== "teacher" || roleCodes.length !== 1 || roleCodes[0] !== "teacher")
      redirect(`${destination}message=delete-failed`);
    const profile = await admin.from("profiles").select("display_name,teacher_profiles(full_name)")
      .eq("user_id", userId).maybeSingle()
      .overrideTypes<{ display_name: string; teacher_profiles: { full_name: string } | null }, { merge: false }>();
    const expected = profile.data?.teacher_profiles?.full_name ?? profile.data?.display_name;
    if (profile.error || !expected?.trim() || text(form, "typedName") !== expected.trim())
      redirect(`${destination}message=invalid`);
    const links = await Promise.all(["courses", "learning_groups", "class_sessions"].map((table) =>
      admin.from(table).select("id").eq("teacher_id", userId).limit(1)));
    if (links.some(({ error }) => error)) redirect(`${destination}message=delete-failed`);
    if (links.some(({ data }) => data?.length)) redirect(`${destination}message=blocked`);
  }

  const result = await admin.auth.admin.deleteUser(userId);
  if (result.error) {
    if (result.error.message?.includes("last active admin")) redirect(`${destination}message=last-admin`);
    redirect(`${destination}message=delete-failed`);
  }
  await audit(admin, account.user.id, userId, "delete");
  revalidatePath("/admin/people");
  if (tab === "teacher") revalidatePath("/admin/teachers");
  redirect(`${destination}message=deleted`);
}

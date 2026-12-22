"use server";

import { getAccount, sessionClient } from "@/lib/supabase/server";
import { refreshEditionPages } from "./edition-cache";

export async function changeEdition(_: string, form: FormData) {
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const action = value("action");
  const account = await getAccount();
  if (!account?.roles.includes("admin")) return "غير مصرح بهذا الإجراء.";
  const client = await sessionClient(true);
  if (!client) return "سجّل الدخول مرة أخرى.";
  const id = value("edition");
  if (!["approve", "reject", "publish"].includes(action)) return "قرار غير صالح.";
  const result = await client.rpc("decide_course_edition", {
    p_id: id, p_action: action, p_reason: value("reason") || null,
  });
  if (result.error || !result.data) return result.error?.code === "42501"
    ? "راجع صلاحيات الحساب والتفويض لهذا المقرر." : "تعذّر الحفظ. راجع بيانات النسخة وحالتها.";
  refreshEditionPages();
  return "تم الحفظ.";
}

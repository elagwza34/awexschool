"use server";

import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function changeEdition(_: string, form: FormData) {
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const action = value("action");
  const writing = action === "save" || action === "submit";
  const account = await getAccount();
  if (!account?.roles.includes(writing ? "teacher" : "admin")) return "غير مصرح بهذا الإجراء.";
  const client = await sessionClient(true);
  if (!client) return "سجّل الدخول مرة أخرى.";
  const id = value("edition");
  let result;
  if (writing) {
    let units;
    try { units = JSON.parse(value("units")); } catch { return "راجع محتوى الوحدات."; }
    result = await client.rpc("save_course_edition", {
      p_id: id, p_course: value("course") || null, p_title: value("title"),
      p_description: value("description"), p_grade: value("grade"), p_track: value("track"),
      p_units: units, p_submit: action === "submit",
    });
  } else {
    if (!["approve", "reject", "publish"].includes(action)) return "قرار غير صالح.";
    const publish = action === "publish";
    if (publish && (!/^\d{1,12}$/.test(value("minor")) || !/^[1-9]\d{0,3}$/.test(value("days"))))
      return "راجع السعر والمدة.";
    result = await client.rpc("decide_course_edition", {
      p_id: id, p_action: action, p_reason: value("reason") || null,
      p_minor: publish ? Number(value("minor")) : null, p_days: publish ? Number(value("days")) : null,
    });
  }
  if (result.error || !result.data) return result.error?.code === "42501"
    ? "راجع صلاحيات الحساب والتفويض لهذا المقرر." : "تعذّر الحفظ. راجع بيانات النسخة وحالتها.";
  for (const path of ["/admin/catalog", "/teacher/courses", "/courses", "/student/courses"]) revalidatePath(path);
  revalidatePath("/courses/[id]", "page");
  return "تم الحفظ.";
}

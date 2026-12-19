"use server";

import { getAccount, sessionClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export type ReviewResult = { note: string; content?: string; id?: string };
export async function reviewMessage(_: ReviewResult, form: FormData): Promise<ReviewResult> {
  const account = await getAccount();
  const db = await sessionClient(true);
  if (!db || !account?.roles.includes("admin")) return { note: "غير مصرح" };
  const reason = String(form.get("reason") ?? "").trim();
  const id = String(form.get("id") ?? "");
  const action = String(form.get("action"));
  if (!reason || reason.length > 500 || !["read","grant","revoke","allow","reject"].includes(action))
    return { note: "يلزم تحديد الإجراء وكتابة سبب واضح." };
  const result = action === "grant" || action === "revoke"
    ? await db.rpc("authorize_chat_review",{p_actor:id,p_grant:action==="grant",p_reason:reason})
    : await db.rpc("review_held_message",{p_id:id,p_reason:reason,p_allow:action==="read"?null:action==="allow"});
  if (result.error || !result.data) return { note: "تعذر إتمام الإجراء. تحقق من التفويض وحالة الرسالة." };
  if (action === "read") return { id, note:"تم تسجيل الاطلاع.", content: result.data };
  revalidatePath("/admin/approvals");
  return { note: "تم تسجيل القرار." };
}

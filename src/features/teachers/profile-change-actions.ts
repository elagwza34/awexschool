"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function requestProfileChange(form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("teacher")) redirect("/account");
  const db = await sessionClient(true);
  const result = await db?.rpc("submit_teacher_profile", {
    p_bio: String(form.get("bio") ?? "").trim(),
    p_phone: String(form.get("phone") ?? "").trim(),
    p_qualification: String(form.get("qualification") ?? "").trim(),
  });
  revalidatePath("/admin/teachers");
  revalidatePath("/teacher/profile");
  redirect("/teacher/profile?result=" + (result?.data && !result.error ? "sent" : "failed"));
}

export async function decideProfileChange(id: string, form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) redirect("/account");
  const db = await sessionClient(true);
  const decision = form.get("decision");
  if (decision !== "approve" && decision !== "reject") redirect("/admin/teachers?message=invalid-review");
  const result = await db?.rpc("review_teacher_profile", {
    p_id: id, p_approve: decision === "approve", p_reason: String(form.get("reason") ?? "").trim() || null,
  });
  revalidatePath("/admin/teachers");
  revalidatePath("/teacher/profile");
  revalidatePath("/teachers");
  redirect("/admin/teachers?message=" + (result?.data === true && !result.error ? "reviewed" : "invalid-review"));
}

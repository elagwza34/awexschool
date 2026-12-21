"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function requestTeacherParent(form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("teacher") || account.roles.some(role => role !== "teacher" && role !== "parent")) {
    redirect("/account?message=portal-denied");
  }
  const db = await sessionClient(true);
  if (!db || form.get("confirm") !== "yes") redirect("/account?portal=teacher&message=parent-failed");
  const result = await db.rpc("request_teacher_parent");
  if (result.error || result.data !== true) redirect("/account?portal=teacher&message=parent-failed");
  revalidatePath("/", "layout");
  redirect("/account?portal=teacher");
}

export async function reviewTeacherParent(form: FormData) {
  const account = await getAccount();
  const id = form.get("request");
  const decision = form.get("decision");
  const target = "/admin/people?tab=teacher&view=reviews";
  if (!account?.roles.includes("admin") || typeof id !== "string" ||
      (decision !== "approve" && decision !== "reject")) redirect("/account?message=portal-denied");
  const db = await sessionClient(true);
  const result = await db?.rpc("review_teacher_parent", {p_id:id,p_approve:decision==="approve"});
  if (!result || result.error || result.data !== true) redirect(target+"&message=role-failed");
  revalidatePath("/", "layout");
  redirect(target+"&message=role-reviewed");
}

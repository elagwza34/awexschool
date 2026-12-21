"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function enableTeacherParent(form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("teacher") || account.roles.some(role => role !== "teacher" && role !== "parent")) {
    redirect("/account?message=portal-denied");
  }
  const db = await sessionClient(true);
  if (!db || form.get("confirm") !== "yes") redirect("/account?portal=teacher&message=parent-failed");
  const result = await db.rpc("enable_teacher_parent");
  if (result.error || result.data !== true) redirect("/account?portal=teacher&message=parent-failed");
  revalidatePath("/", "layout");
  redirect("/account?portal=parent&message=parent-enabled#family");
}

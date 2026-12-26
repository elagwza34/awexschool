"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { teacherThumbnail } from "./thumbnail";
import { validEducationalName } from "./educational-name-validation";

export async function requestProfileChange(form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("teacher")) redirect("/account");
  const db = await sessionClient(true);
  const rawName = form.get("educationalName") ?? "";
  if (!validEducationalName(rawName)) {
    redirect("/account?portal=teacher&message=profile-failed");
  }
  const name = rawName.trim();
  const years = String(form.get("years") ?? "").trim();
  if (years && !/^\d{1,5}$/.test(years)) redirect("/account?portal=teacher&message=profile-failed");
  const photo=form.get("photo");
  let token=null;
  if(photo instanceof File&&photo.size){
    const image=await teacherThumbnail(photo);
    if(image)token=(await ownerClient()?.rpc("intro_photo",{p_actor:account.user.id,p_image:image}))?.data;
    if(!token)redirect("/account?portal=teacher&message=photo-failed");
  }
  const result=await db?.rpc("intro_profile",{
    p_name:name||null,p_years:years?Number(years):null,p_method:String(form.get("method")??"").trim(),p_photo:token,
    p_bio: String(form.get("bio") ?? "").trim(),
    p_phone: String(form.get("phone") ?? "").trim(),
    p_qualification: String(form.get("qualification") ?? "").trim(),
  });
  revalidatePath("/admin/people");
  revalidatePath("/account");
  redirect("/account?portal=teacher&message=profile-" + (result?.data && !result.error ? "sent" : "failed"));
}

export async function decideProfileChange(id: string, form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) redirect("/account");
  const db = await sessionClient(true);
  const decision = form.get("decision");
  if (decision !== "approve" && decision !== "reject") redirect("/admin/people?tab=teacher&view=reviews&message=invalid-review");
  const result = await db?.rpc("review_teacher_profile", {
    p_id: id, p_approve: decision === "approve", p_reason: String(form.get("reason") ?? "").trim() || null,
  });
  revalidatePath("/admin/people");
  revalidatePath("/account");
  revalidatePath("/teachers");
  redirect("/admin/people?tab=teacher&view=reviews&message=" + (result?.data === true && !result.error ? "reviewed" : "invalid-review"));
}

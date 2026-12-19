"use server";

import { revalidatePath } from "next/cache";
import { getAccount,sessionClient } from "@/lib/supabase/server";

export async function saveOperation(_:string,form:FormData) {
  const db=await sessionClient(true);
  const account=await getAccount();
  if(!db||!account) return "failed";
  if(form.get("kind")==="parent_review"&&!account.roles.includes("parent")) return "failed";
  if(form.has("recommendation")){
    if(!account.roles.includes("teacher"))return "failed";
    const result=await db.rpc("recommend_excuse",{p_id:form.get("id"),p_note:form.get("body")});
    if(!result.data||result.error)return "failed";
    revalidatePath("/teacher/attendance");
    revalidatePath("/admin", "layout");
    revalidatePath("/finance");
    return "saved";
  }
  const number=(key:string)=>form.get(key)?Number(form.get(key)):null;
  const response=form.has("policy")?await db.rpc("followup_rules",{
    p_save:true,p_attendance:number("attendance"),p_homework:number("homework"),p_exam:number("exam")
  }):form.has("decision")?await db.rpc("decide_operation",{
    p_id:form.get("id"),p_accept:form.get("decision")==="accept",p_reply:form.get("body")
  }):await db.rpc("submit_operation",{
    p_kind:form.get("kind"),p_resource:form.get("resource"),p_student:form.get("student")||null,
    p_body:form.get("body"),p_token:form.get("token")
  });
  if(response.error||!response.data) return "failed";
  for(const path of ["/teacher","/admin","/finance","/account","/student","/parent"]) revalidatePath(path,"layout");
  return "saved";
}

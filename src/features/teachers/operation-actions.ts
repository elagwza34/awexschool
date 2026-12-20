"use server";

import { revalidatePath } from "next/cache";
import { getAccount,sessionClient } from "@/lib/supabase/server";

export async function saveOperation(_:string,form:FormData) {
  const db=await sessionClient(true);
  const account=await getAccount();
  if(!db||!account) return "failed";
  if(form.get("kind")==="parent_review"&&!account.roles.includes("parent")) return "failed";
  if(form.has("academic")){
    const mode=form.get("academic"),id=form.get("id"),change=form.get("change"),body=form.get("body");
    const result=mode==="profile"?await db.rpc("request_student_record",{p_name:form.get("name"),p_grade:form.get("grade"),p_year:Number(form.get("year")),p_reason:body,p_token:crypto.randomUUID()})
      :mode==="rollover"?await db.rpc("progress_learner",{p_current:id,p_year:Number(form.get("year")),p_grade:form.get("grade")})
      :mode==="transfer"?await db.rpc("request_group_change",{p_item:id,p_target:form.get("target"),p_token:crypto.randomUUID(),p_reason:body})
      :mode==="mark"?await db.rpc("object_to_mark",{p_session:id,p_desired:change,p_token:crypto.randomUUID(),p_body:body})
      :mode==="choice"?await db.rpc("recommendation_choice",{p_id:id,p_action:change})
      :await db.rpc("review_mark_dispute",{p_id:id,p_action:mode==="escalate"?"escalate":change,p_reason:body});
    if(result.error||!result.data)return "failed";
    for(const path of ["/teacher","/admin","/student","/parent","/account"])revalidatePath(path,"layout");
    return "saved";
  }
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

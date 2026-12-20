"use server";
import {revalidatePath} from "next/cache";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {parseOperationTime} from "@/features/sessions/session-time";

export async function updateEvaluation(_:string,form:FormData){
 const user=await getAccount();
 const db=await sessionClient(true);
 if(!db||!user)return "failed";
 const field=(name:string)=>String(form.get(name)??"").trim();
 const task=field("task");
 let result;
 if(user.roles.includes("teacher")&&task==="prepare"){
   const until=parseOperationTime(field("until"));
   if(!until||!field("pass"))return "failed";
   result=await db.rpc("prepare_mapped_pair",{p_skills:field("skills").split(/\r?\n/).map(v=>v.trim()),p_class:field("id"),p_template:field("template"),p_final:field("final"),p_rubric:field("rubric"),
     p_duration:Number(field("minutes")),p_pass:Number(field("pass")),p_until:until,p_before:parseOperationTime(field("before"))});
 }else if(user.roles.includes("teacher")&&task==="grade"&&field("points")){
   result=await db.rpc("exam_grade_question",{p_attempt:field("id"),p_ordinal:Number(field("ordinal")),
    p_points:Number(field("points")),p_feedback:field("feedback"),p_reason:field("reason")||null});
 }else if(user.roles.includes("admin")&&task==="operations"&&field("reason")){
   result=await db.rpc("close_remedial_operations",{p_class:field("id"),p_reason:field("reason")});
 }else if(user.roles.includes("admin")&&task==="academic"){
   result=await db.rpc("remedial_transition",{p_class:field("id"),p_status:"completed"});
 }else if(user.roles.includes("admin")&&task==="publish"){
   result=await db.rpc("exam_transition",{p_version:field("id"),p_state:"published"});
 }else if(user.roles.includes("admin")&&task==="release"){
   result=await db.rpc("exam_release",{p_attempt:field("id")});
 }
 if(!result||result.error||result.data===false)return "failed";
 for(const path of ["/teacher/remedial-classes","/admin/remedial-classes","/exams","/parent/progress","/student/reports","/student/remedial-classes"])revalidatePath(path);
 return "saved";
}

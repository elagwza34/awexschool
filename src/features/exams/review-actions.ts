"use server";

import {sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";

export async function submitReview(_:string,form:FormData){
 const db=await sessionClient(true);
 if(!db)return "failed";
 const action=form.get("action"),id=form.get("id"),reason=form.get("reason");
 const points=form.get("points")?Number(form.get("points")):null;
 const result=action==="request"?await db.rpc("ask_exam_review",{p_attempt:id,p_ordinal:Number(form.get("ordinal")),p_body:reason,p_token:crypto.randomUUID()})
 :action==="accept"||action==="reject"?await db.rpc("finalize_exam_review",{p_request:id,p_accept:action==="accept",p_points:points,p_reason:reason})
 :await db.rpc("assess_exam_review",{p_request:id,p_action:action,p_points:points,p_reason:reason});
 if(result.error||result.data!==true)return "failed";
 for(const path of ["/student","/teacher","/admin","/parent","/exams"])revalidatePath(path,"layout");
 return "saved";
}

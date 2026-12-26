"use server";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";

export async function saveReviewStep(id:string,step:number,decision:string,note:string,previous:number){
 const db=await sessionClient(true);
 if(!db||!(await getAccount())?.roles.includes("admin")||typeof note!=="string"||note.length>1500||
    !Number.isInteger(step)||step<0||step>5||!Number.isSafeInteger(previous)||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return false;
 const {data,error}=await db.rpc("save_teacher_review",{p_application:id,p_step:step,p_decision:decision,p_note:note.trim(),p_previous:previous});
 if(error||!data)return false;
 for(const path of ["/admin/people","/admin/approvals","/account/teacher"])revalidatePath(path);
 return true;
}

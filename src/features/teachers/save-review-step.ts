"use server";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";

export async function saveReviewStep(id:string,step:number,decision:string,note:string,previous:number,revision?:string){
 const db=await sessionClient(true);
 if(!db||!(await getAccount())?.roles.includes("admin")||typeof note!=="string"||note.length>1500||
    !Number.isInteger(step)||step<0||step>5||!Number.isSafeInteger(previous)||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return false;
 const {data,error}=decision==="approved"?await db.rpc("approve_teacher_stage",{r:id,s:step,revision,memo:note.trim()}):await db.rpc("save_teacher_review",{p_application:id,p_step:step,p_decision:decision,p_note:note.trim(),p_previous:previous});
 if(error||!data)return false;
 for(const path of ["/admin/people","/account/teacher"])revalidatePath(path);
 return true;
}

export async function requestChanges(r:string,s:number,revision:string,targets:string[],memo:string){
 const db=await sessionClient(true);
 if(!db||!(await getAccount())?.roles.includes("admin")||!Array.isArray(targets)||!targets.length||!memo.trim())return false;
 const result=await db.rpc("request_teacher_changes",{r,s,revision,targets,memo});
 if(result.error||!result.data)return false;
 for(const path of ["/admin/people","/account/teacher","/teachers/apply"])revalidatePath(path);
 return true;
}

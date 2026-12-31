"use server";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";

export async function reviewFile(ref:string,field:string,previous:number,op:string,memo:string){
 if(!(await getAccount())?.roles.includes("admin")||!["approved","rejected","replace"].includes(op)||typeof memo!=="string"||memo.length>500||(!memo.trim()&&op!=="approved"))return false;
 const db=await sessionClient(true);
 const result=await db?.rpc("review_teacher_file",{ref,field,previous,op,memo:memo.trim()});
 if(!result?.data||result.error)return false;
 revalidatePath("/admin/people");
 revalidatePath("/account/teacher");
 return true;
}

export async function answerRequest(ref:string,id:number,form:FormData){
 const answer=String(form.get("answer")??"").trim();
 if(!answer||answer.length>1500)return false;
 const result=await (await sessionClient(true))?.rpc("answer_teacher_request",{ref,request_id:id,answer});
 if(!result?.data||result.error)return false;
 revalidatePath("/account/teacher");
 revalidatePath("/admin/people");
 return true;
}

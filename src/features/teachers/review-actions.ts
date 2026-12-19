"use server";
import {getAccount,ownerClient,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
import {openDestination,sealDestination} from "@/features/finance/destination-seal";
import {intakeFiles} from "./intake-files";
import {parseOperationTime} from "@/features/sessions/session-time";

function destinationKey(){
  const value=process.env.TEACHER_DESTINATION_KEY;
  if(!value||!/^([0-9a-f]{2}){32}$/i.test(value))throw Error("Unavailable");
  return Buffer.from(value,"hex");
}

export async function revealInstruction(id:string){
 const db=await sessionClient(true);
 if(!db||!(await getAccount())?.roles.includes("admin"))return null;
 const row=await db.rpc("read_instruction",{p_payout:id});
 if(!row.data||row.error)return null;
 try{return {channel:String(row.data.channel),value:openDestination(destinationKey(),row.data,row.data.sealed)};}
 catch{return null;}
}

export async function processReview(_:string,form:FormData){
 const db=await sessionClient(true);
 const account=await getAccount();
 if(!db||!account)return "failed";
 const read=(k:string)=>String(form.get(k)??"").trim();
 const mode=read("mode");
 const id=read("id");
 const admin=account.roles.includes("admin"),teacher=account.roles.includes("teacher");
 const choice=read("decision");
 const decision={p_id:id,p_accept:choice==="yes",p_reason:read("reason")};
 let result;
 if(mode==="specialization"&&teacher)result=await db.rpc("request_specialization",{
   p_grade:read("grade"),p_subject:read("subject"),p_evidence:read("evidence")});
 else if(mode==="content"&&(teacher||admin))result=await db.rpc("request_production",{p_edition:id,p_work:read("work"),p_reference:read("reference"),p_evidence:read("evidence")});
 else if(mode==="destination"&&teacher){
   const channel=read("channel"),value=read("destination"),suffix=value.slice(-4);
   if(!process.env.TEACHER_DESTINATION_CHANNELS?.split(",").includes(channel)||!(/^[a-z0-9@._+-]{8,100}$/i.test(value))||
     !/^[A-Za-z0-9]{4}$/.test(suffix))return "invalid";
   let sealed;
   try{sealed=sealDestination(destinationKey(),{id,teacher:account.user.id,channel,suffix},value);}catch{return "unavailable";}
   const envelope={p_id:id,p_channel:channel,p_suffix:suffix,p_sealed:sealed};
   const holder=read("holder");
   const proof=await intakeFiles(form,["ownership"]);
   if(!proof?.ownership||holder.length<2||holder.length>160||!["bank","wallet","instapay"].includes(channel))return "invalid";
   const owner=ownerClient();
   if(!owner)return "unavailable";
   const bound=await owner.rpc("bind_destination",{...envelope,p_teacher:account.user.id});
   if(bound?.data!==true)return "unavailable";
   const saved=await owner.from("teacher_intake_records").insert({kind:"destination",reference:id,actor:account.user.id,details:{holder},files:proof});
   if(saved.error)return "failed";
   result=await db.rpc("submit_destination",envelope);
 }else if(mode==="identity"&&teacher)result=await db.rpc("verify_destination",{p_id:id,p_cancel:read("cancel")==="yes"});
 else if(admin&&["yes","no"].includes(choice)){
   if(mode==="specialization-review")result=await db.rpc("review_specialization",decision);
   else if(mode==="content-review")result=await db.rpc("review_production",{...decision,p_minor:choice==="yes"?read("minor"):null});
   else if(mode==="destination-review"){
     const at=read("effective")?parseOperationTime(read("effective")):null;
     if(read("effective")&&!at)return "invalid";
     result=await db.rpc("review_destination",{...decision,p_effective:at});
   }
 }
 if(!result?.data||result.error)return "failed";
 for(const path of ["/admin/people","/admin/catalog","/account","/teacher/courses","/teacher/finance","/teacher/remedial-classes","/finance"])revalidatePath(path);
 return "saved";
}

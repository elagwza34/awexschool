"use server";
import {ownerClient,sessionClient} from "@/lib/supabase/server";
import {verifiedGoogleIdentity} from "@/features/auth/google-flow";
import {readTeacherSessionAccount} from "./teacher-session";
import {draftValues} from "./intake-values";

export async function teacherDraft(form?:FormData):Promise<Record<string,string[]>|null>{
  const db=await sessionClient(),owner=ownerClient();
  if(!db||!owner)return null;
  const account=await readTeacherSessionAccount(db,true);
  let actor=account?.applicant||account?.roles.some(role=>["student","parent"].includes(role))?account.user.id:null;
  if(!actor){
    const user=(await db.auth.getUser()).data.user;
    if(!user||!verifiedGoogleIdentity(user)||(await db.rpc("google_account_state")).data!=="incomplete")return null;
    actor=user.id;
  }
  const table=owner.from("teacher_intake_records");
  if(form){
    const details=draftValues(form);
    if(!details)return null;
    const previous=await table.select("details").eq("kind","draft").eq("reference",actor).eq("actor",actor).maybeSingle();
    if(previous.error)return null;
    const original=previous.data?.details??{};
    const merged=details.applicationRef?{...original,...details}:{...details,official:original.official,applicationRef:original.applicationRef};
    const result=await table.upsert({kind:"draft",reference:actor,actor,details:merged,created_at:new Date().toISOString()},{onConflict:"kind,reference"});
    return result.error?null:details;
  }
  const result=await table.select("details").eq("kind","draft").eq("reference",actor).eq("actor",actor).maybeSingle();
  return result.data?.details??null;
}

import "server-only";
import {cache} from "react";
import {getAccount,ownerClient,sessionClient} from "@/lib/supabase/server";
import {profileStatus,type ProfileStatus} from "./profile-status";

// Only return derived flags. No file bodies, identity fields or agreement text leave the server.
export async function linkedProfiles(ids:string[]){
 const result=new Map<string,ProfileStatus>();
 const account=await getAccount();
 if(!account||!ids.length||(!account.roles.includes("admin")&&
  !(account.roles.includes("teacher")&&ids.every(id=>id===account.user.id))))return result;
 const db=ownerClient();
 if(!db)return result;
 const [profiles,apps]=await Promise.all([
  db.from("teacher_profiles").select("user_id,full_name,subject_id,qualification,experience_years,bio,onboarding_details").in("user_id",ids),
  db.from("teacher_applications").select("id,teacher_user_id,status").in("teacher_user_id",ids).eq("status","accepted")
 ]);
 if(profiles.error||apps.error||!Array.isArray(apps.data)||!Array.isArray(profiles.data))return result;
 const refs=apps.data.map(a=>a.id);
 if(!refs.length)return result;
 const intake=await db.from("teacher_intake_records")
  .select("reference,kind,official:details->>name,version:details->>acceptedVersion,agreement:details->>agreement,card:files->card->>ext,degree:files->degree->>ext")
  .in("reference",refs).in("kind",["identity","review","verified"]);
 if(intake.error||!Array.isArray(intake.data))return result;
 const counts=await (await sessionClient())?.rpc("teacher_stage_counts",{refs});
 for(const id of ids){
  const matches=apps.data.filter(a=>a.teacher_user_id===id&&a.status==="accepted");
  if(matches.length!==1)continue;
  const rows=intake.data.filter(r=>r.reference===matches[0].id);
  const identity=rows.find(r=>r.kind==="identity");
  const review=rows.find(r=>r.kind==="review");
  result.set(id,{approved:counts?.data?.[matches[0].id],...profileStatus(profiles.data.find(p=>p.user_id===id),{
    identity:!!(identity?.official?.trim()&&identity.card&&identity.degree),
    agreement:!!(identity?.version&&review?.agreement?.trim()),
    verified:rows.some(r=>r.kind==="verified")
  },true)});
 }
 return result;
}

export const myTeacherProfile=cache(async()=>{
 const account=await getAccount();
 if(account?.roles.includes("teacher"))return (await linkedProfiles([account.user.id])).get(account.user.id);
});

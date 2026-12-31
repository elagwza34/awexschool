import "server-only";
import {cache} from "react";
import {ownerClient, sessionClient} from "@/lib/supabase/server";
import {readTeacherSessionAccount} from "./teacher-session";

// A URL, email or application reference never determines the applicant.
export const currentApplication=cache(async()=>{
  const db=await sessionClient();
  const account=db?await readTeacherSessionAccount(db,true):null;
  if(!account)return {state:"guest"} as const;
  if(account.roles.includes("teacher"))return {state:"active"} as const;
  if(!account.applicant&&!account.roles.some(role=>role==="student"||role==="parent"))return {state:"unrelated"} as const;
  const actor=account.user.id;
  const owner=ownerClient();
  if(!owner||!/^[a-f0-9-]{36}$/i.test(actor))return {state:"error"} as const;
  const {data,error}=await owner.from("teacher_applications")
    .select("id,full_name,status,created_at,requester_id,applicant:details->>verified_applicant,subjects(name)")
    .or("requester_id.eq."+actor+",details->>verified_applicant.eq."+actor)
    .not("email_verified_at","is",null).is("teacher_user_id",null)
    .order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error)return {state:"error"} as const;
  if(!data)return {state:"empty",applicant:account.applicant} as const;
  if((data.requester_id??data.applicant)!==actor||!["pending","accepted","rejected"].includes(data.status))return {state:"error"} as const;
  const subject=Array.isArray(data.subjects)?data.subjects[0]:data.subjects;
  const requests=await db?.rpc("my_teacher_information",{p_application:data.id});
  const information:string[]=requests?.data?.map((r:{note:string})=>r.note)??[];
  return {id:String(data.id),information,state:"submitted",status:data.status as "pending"|"accepted"|"rejected",
    name:String(data.full_name),subject:subject?.name,createdAt:data.created_at,
    email:account.user.email,linked:!account.applicant} as const;
});

"use server";

import {revalidatePath} from "next/cache";
import {getAccount,ownerClient,sessionClient} from "@/lib/supabase/server";
import {readTeacherSessionAccount} from "./teacher-session";
import {citiesFor} from "./teaching-locations";
import {canTeachGrade,subjectFields} from "@/features/structure/subject-catalog";
import {targetFields,type ReviewState,type Values} from "./correction-model";

function refresh(){
 for(const path of ["/admin/people","/account/teacher","/account","/teachers/apply"])revalidatePath(path);
}

export async function decideTarget(r:string,p:boolean,k:string,v:number,op:string,memo:string,more:string){
 const db=await sessionClient(true);
 if(!db||!(await getAccount())?.roles.includes("admin")||!["changes","rejected","approved"].includes(op)
   ||typeof memo!=="string"||typeof more!=="string"||memo.length>1000||more.length>500||op!=="approved"&&!memo.trim())return false;
 const saved=await db.rpc("review_teacher_target",{r,p,k,v,op,memo,more});
 if(!saved.data||saved.error)return false;
 refresh();
 return true;
}

type Submission={k:string;v:number;form:FormData};
export async function submitTarget(r:string,p:boolean,k:string,v:number,form:FormData){
 return submitChanges(r,p,[{k,v,form}]);
}

export async function submitChanges(r:string,p:boolean,entries:Submission[]){
 if(!Array.isArray(entries)||!entries.length||entries.length>32)return false;
 const db=await sessionClient(true),service=ownerClient();
 if(!db||!service||typeof p!=="boolean")return false;
 const user=await readTeacherSessionAccount(db,true);
 if(!user||p&&!user.roles.includes("teacher"))return false;
 const state:ReviewState=(await db.rpc("teacher_correction_state",{r,p})).data;
 if(!state||state.closed)return false;
 const items=[];
 for(const {k,v,form} of entries){
 if(typeof k!=="string"||!Number.isSafeInteger(v)||!(form instanceof FormData))return false;
 const fields=targetFields(state,k);
 if(!fields.length||Array.from(form.keys()).some(key=>!fields.includes(key)))return false;
 const proposal:Values={};
 for(const field of fields){
  const values=form.getAll(field);
  if(fields.length>1&&values.length===1&&values[0]===""&&!state.values[field]&&(["university","college","department"].includes(field)||p&&["displayName","experience","approach"].includes(field))){
   proposal[field]=state.values[field];
   continue;
  }
  if(!values.length||values.some(x=>typeof x!=="string"||!x.trim())||field!=="grades"&&values.length!==1)return false;
  const value=String(values[0]).trim();
  if(field==="experience"&&!/^\d{1,5}$/.test(value))return false;
  proposal[field]=field==="grades"?[...new Set(values.map(String))]:field==="experience"?Number(value):value;
 }
 const merged={...state.values,...proposal};
 if(fields.some(f=>["subject","grades"].includes(f))){
  const {data}=await service.from("subjects").select(subjectFields).eq("id",merged.subject).maybeSingle();
  if(!data||!Array.isArray(merged.grades)||merged.grades.some(g=>!canTeachGrade(data,g)))return false;
 }
 if("country" in merged&&fields.some(f=>["country","city","governorate"].includes(f))
    &&!citiesFor(String(merged.country),String(merged.governorate)).length)return false;
 items.push({k,v,proposal});
 }
 const result=items.length===1?await service.rpc("resubmit_teacher_target",{r,p,...items[0],caller:user.user.id})
 :await service.rpc("resubmit_teacher_changes",{r,p,items,caller:user.user.id});
 if(result.error||!result.data)return false;
 refresh();
 return true;
}

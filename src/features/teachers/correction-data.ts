import "server-only";
import {sessionClient,ownerClient} from "@/lib/supabase/server";
import {canTeachGrade,subjectFields,type SubjectScope} from "@/features/structure/subject-catalog";
import type {ReviewState} from "./correction-model";

export async function correctionState(r:string,p=false):Promise<ReviewState|null>{
 const result=await (await sessionClient())?.rpc("teacher_correction_state",{r,p});
 return result?.data?.values&&result.data.history?result.data:null;
}
export function correctionOptions(subjects:({id:string;name:string}&SubjectScope)[],grades:{id:string;name:string}[]){
 return {grades,subjects:subjects.filter(s=>s.active!==false).map(s=>({id:s.id,name:s.name,allowed:grades.filter(g=>canTeachGrade(s,g.id)).map(g=>g.id)}))};
}
export async function applicantOptions(){
 const db=ownerClient();
 if(!db)return;
 const [subjects,grades]=await Promise.all([db.from("subjects").select(subjectFields),db.from("grades").select("id,name")]);
 return correctionOptions(subjects.data??[],grades.data??[]);
}

import {CalendarDownload} from "./calendar-download";
import type {CalendarSlot} from "./schedule-ics";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {loadEnrollmentLearners} from "@/features/catalog/catalog-data";
import {StatementExport} from "@/shared/components/statement-export";

type Scope="attendance"|"academic"|"assessments";

async function allowed(user:string,student:string,scope:Scope){
 const account=await getAccount();
 if(!account?.roles.includes("parent")||account.user.id!==user)return false;
 const result=await loadEnrollmentLearners(await sessionClient(),user);
 return result.state==="ready"&&result.data.some(l=>l.student_id===student&&
   (l.guardian_access==null||["exports",scope].every(k=>l.guardian_access?.includes(k))));
}

export async function GuardianExport({student,scope,user,title,columns,rows,events}:{
 student:string;scope:Scope;user:string;title:string;columns:string[];rows:string[][];events:CalendarSlot[];
}){
 if(!rows.length||!await allowed(user,student,scope))return null;
 async function verify(){
   "use server";
   return allowed(user,student,scope);
 }
 return <><CalendarDownload events={events} verifyAction={verify}/><StatementExport title={title} columns={columns} rows={rows} check={verify}/></>;
}

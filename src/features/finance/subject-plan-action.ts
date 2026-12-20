"use server";

import {revalidatePath} from "next/cache";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {parseCairoSessionStart} from "@/features/sessions/session-time";

export async function publishSubjectPlan(_:string,data:FormData) {
  const account=await getAccount();
  if(!account?.roles.includes("admin"))return "غير مصرح";
  const db=await sessionClient(true);
  if(!db)return "تعذر الاتصال";
  const staged=data.has("staged");
  const schedule=data.getAll("item").map((id,i)=>staged?{
    id,amount:String(data.getAll("amount")[i]),due:parseCairoSessionStart(String(data.getAll("date")[i])),opens:data.getAll("opens")[i]==="yes"
  }:({
    id, due:parseCairoSessionStart(String(data.get("due-"+id)))
  })).sort((a,b)=>(a.due??"").localeCompare(b.due??""));
  const grace=String(data.get("grace")??"");
  if(!/^\d+$/.test(grace)||schedule.some(row=>!row.due))return "راجع مواعيد القاهرة وفترة السماح";
  const result=await db.rpc(staged?"publish_staged_plan":"publish_subject_plan",{p_booking:data.get("booking"),p_schedule:schedule,p_grace:Number(grace)});
  if(result.error||result.data!==true)return "تعذر النشر. تحقق من حالة الحجز ومهلة المقعد وتفويض المواد.";
  revalidatePath("/finance");
  revalidatePath("/account");
  return "نُشرت الخطة";
}

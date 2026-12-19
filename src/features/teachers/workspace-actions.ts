"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount,sessionClient } from "@/lib/supabase/server";
import { localDate,minute } from "./workspace";

async function teacherClient(){
  const account=await getAccount();
  if(!account?.roles.includes("teacher")) redirect("/account");
  const client=await sessionClient(true);
  if(!client) redirect("/teacher");
  return client;
}
const read=(form:FormData,key:string)=>String(form.get(key)??"").trim();

export async function updateAvailability(form:FormData){
  const client=await teacherClient();
  const day=read(form,"weekday"),remove=read(form,"remove");
  const start=minute(read(form,"start")),end=minute(read(form,"end"));
  const path="/account?portal=teacher&hours=";
  if(!remove&&(!/^[0-6]$/.test(day)||start<0||end<=start)) redirect(path+"invalid");
  const {data,error}=await client.rpc("change_teacher_hours",{p_day:Number(day),p_start:start,p_end:end,p_remove:remove||null});
  revalidatePath("/account");
  redirect(path+(!error&&data===true?"saved":"invalid"));
}

function homeworkReturn(form:FormData) {
  const group=read(form,"contextGroup");
  return "/teacher/assignments?"+(group?"group="+encodeURIComponent(group)+"&":"")+"result=";
}

export async function publishHomework(form:FormData) {
  const client=await teacherClient();
  const title=read(form,"title"),instructions=read(form,"instructions"),due=read(form,"due");
  const path=homeworkReturn(form);
  if(title.length<3||title.length>120||!instructions||instructions.length>5000||
    !/^\d{4}-\d{2}-\d{2}$/.test(due)||due<localDate(new Date())) redirect(path+"invalid");
  const {data,error}=await client.rpc("publish_group_homework",{p_late:form.has("allow_late"),
    p_group:read(form,"group"),p_title:title,p_instructions:instructions,p_due:due});
  revalidatePath("/teacher","layout");
  redirect(path+(!error&&data?"saved":"invalid"));
}

export async function reviewHomework(form:FormData) {
  const client=await teacherClient();
  const task=read(form,"task"),student=read(form,"student"),feedback=read(form,"feedback");
  const failed=homeworkReturn(form)+"invalid";
  if(!feedback||feedback.length>5000) redirect(failed);
  const rows=await client.rpc("teacher_homework_responses",{p_task:task});
  if(rows.error||!Array.isArray(rows.data)||!rows.data.some(row=>row.student===student)) redirect(failed);
  const result=await client.rpc("teacher_assignment_write",{p_action:"review",p_id:task,p_student:student,p_feedback:feedback});
  revalidatePath("/teacher","layout");
  redirect(!result.error&&result.data?homeworkReturn(form)+"reviewed&task="+encodeURIComponent(task):failed);
}

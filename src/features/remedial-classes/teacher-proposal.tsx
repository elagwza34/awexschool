import {extraGrades} from "@/features/teachers/teacher-reviews";
import { randomUUID } from "node:crypto";
import { getAccount,sessionClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function propose(form:FormData) {
  "use server";
  const actor=await getAccount();
  if(!actor?.roles.includes("teacher")) redirect("/account");
  const read=(name:string)=>String(form.get(name)??"").trim();
  const db=await sessionClient(true);
  const result=await db?.rpc("teacher_propose_remedial",{
    p_id:read("id"),p_grade:read("grade"),p_name:read("name"),p_goals:read("goals"),
    p_plan:read("plan"),p_start:read("start"),p_end:read("end"),p_mode:read("mode"),
  });
  revalidatePath("/admin/remedial-classes");
  redirect("/teacher/remedial-classes?result="+(result?.data&&!result.error?"submitted":"invalid"));
}

export async function TeacherProposal({result}:{result?:string}){
  const db=await sessionClient();
  const allowed=await db?.rpc("teacher_edition_grades");
  if(!Array.isArray(allowed?.data)) return <p role="alert">تعذر تحميل التخصصات المعتمدة.</p>;
  const additional=await extraGrades();
  if(!allowed.data.length&&!additional.length) return <p>يلزم اعتماد التخصص قبل اقتراح فصل تقوية.</p>;
  const primary=allowed.data.length?await db?.from("grades").select("id,name").in("id",allowed.data):null;
  const grades={data:[...(primary?.data??[]),...additional]};
  if(!grades.data.length) return <p role="alert">تعذر تحميل الصفوف.</p>;
  return <>
    {result==="submitted"&&<p role="status">تم إرسال المقترح للإدارة. لن يتاح للطلاب قبل الاعتماد.</p>}
    {result==="invalid"&&<p role="alert">تعذر الإرسال. راجع التخصص والتواريخ والحقول.</p>}
    <details className="soft-card p-4"><summary className="cursor-pointer font-bold">اقتراح فصل تقوية</summary>
      <form action={propose} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={randomUUID()}/>
        <h3 className="font-bold sm:col-span-2">بيانات الفصل</h3>
        <label>اسم الفصل<input name="name" className="field" required minLength={3} maxLength={120}/></label>
        <label>الصف<select name="grade" className="field" required>{grades.data.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>نوع الفصل<select name="mode" className="field"><option value="individual">فردي</option><option value="group">جماعي</option></select></label>
        <h3 className="border-t pt-3 font-bold sm:col-span-2">المحتوى وفترة التدريس المقترحة</h3>
        <label className="sm:col-span-2">الأهداف<textarea name="goals" className="field" required maxLength={2000}/></label>
        <label className="sm:col-span-2">خطة التدريس<textarea name="plan" className="field" required maxLength={2000}/></label>
        <label>البداية<input name="start" type="date" className="field" required/></label>
        <label>النهاية<input name="end" type="date" className="field" required/></label>
        <button className="min-h-11 rounded-lg bg-primary text-white">إرسال للإدارة</button>
      </form></details></>;
}

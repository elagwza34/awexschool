import { getAccount, sessionClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

async function save(form:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const result=await (await sessionClient(true))?.rpc("attendance_rules",{
    p_min:Number(form.get("minimum")),p_grace:Number(form.get("grace")),p_hours:Number(form.get("hours"))
  });
  redirect("/admin/attendance?tab=rules&message="+(result?.data?"rules-saved":"rules-error"));
}

export async function AdminRules({message}:{message?:string}){
  if(!(await getAccount())?.roles.includes("admin")) return null;
  const rules=(await (await sessionClient())?.rpc("attendance_rules"))?.data;
  if(!rules) return <p>تعذر تحميل إعدادات الحضور.</p>;
  return <form action={save} className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">سياسة الحصص الجديدة</h2>
    {message==="rules-saved"&&<p role="status">تم الحفظ. تحتفظ الحصص السابقة بسياستها.</p>}
    {message==="rules-error"&&<p role="alert">تعذر حفظ السياسة.</p>}
    <label>الحد الأدنى للحضور ٪<input className="field" type="number" required min={1} max={100} name="minimum" defaultValue={rules.minimum}/></label>
    <label>سماح التأخير بالدقائق<input className="field" type="number" required min={0} max={1440} name="grace" defaultValue={rules.grace}/></label>
    <label>مهلة المراجعة بالساعات<input className="field" type="number" required min={1} max={720} name="hours" defaultValue={rules.hours}/></label>
    <button className="min-h-11 underline">حفظ السياسة</button>
  </form>;
}

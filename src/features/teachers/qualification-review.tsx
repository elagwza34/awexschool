import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {queueWindow} from "@/dashboards/admin/components/admin-list-query";
import { getAccount,sessionClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { QualificationUpload } from "./qualification-upload";

async function verify(form:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const saved=await (await sessionClient(true))?.rpc("verify_qualification",{
    p_name:form.get("key"),p_reason:form.get("reason"),p_approved:form.get("decision")==="yes"
  });
  redirect("/admin/people?tab=teacher&view=reviews&message="+(saved?.data?"qualification-saved":"qualification-error"));
}

type DocumentRow={teacher:string;key:string;approved:boolean|null;reason:string|null};
export async function Qualifications({admin=false,message,query={}}:{query?:object;admin?:boolean;message?:string}){
  if(!(await getAccount())?.roles.includes(admin?"admin":"teacher")) return null;
  const result=await (await sessionClient())?.rpc("qualification_files",{p_admin:admin});
  if(!Array.isArray(result?.data)) return <p>تعذر تحميل مستندات المؤهل.</p>;
  const rows:DocumentRow[]=result.data;
  const list=queueWindow(rows,query,"qualification",r=>r.teacher);
  return <section className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">التحقق من المؤهلات</h2>
    {message==="qualification-saved"&&<p role="status">تم تسجيل القرار.</p>}
    {message==="qualification-error"&&<p role="alert">تعذر تسجيل القرار.</p>}

    {!admin&&!rows.some(r=>r.approved===null)&&<QualificationUpload/>}
    {admin?<AdminRecords label="التحقق من المؤهلات" scope="qualification" search="اسم المدرس" total={list.total}
      columns={[{label:"المدرس",sort:"name"},{label:"الحالة"}]}
      rows={list.rows.map(r=>({id:r.key,title:r.teacher,cells:[r.teacher,r.approved===null?"قيد المراجعة":r.approved?"مقبول":"مرفوض"],details:<div className="space-y-4">
      <a className="underline" href={"/api/portal-file?key="+encodeURIComponent(r.key)}>مستند {r.teacher}</a>
      <form action={verify} className="flex flex-wrap gap-3">
        <input type="hidden" name="key" value={r.key}/>
        <label>سبب القرار<input className="field" name="reason" required maxLength={500}/></label>
        <button className="min-h-11 underline" name="decision" value="yes">اعتماد</button>
        <button className="min-h-11 underline" name="decision" value="no">رفض</button>
      </form></div>}))}/>:rows.map(r=><div key={r.key}>
      <a className="underline" href={"/api/portal-file?key="+encodeURIComponent(r.key)}>مستند {r.teacher}</a>
      <p>{r.approved===null?"قيد المراجعة":r.approved?"مقبول":"مرفوض"} {r.reason}</p>
    </div>)}
  </section>;
}

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";

import {labels} from "./guardian-labels";
type Entry = {
  guardian:string; student:string; guardian_name:string; student_name:string;
  permissions:string[]|null; revision:string;
};

async function changeAccess(form:FormData) {
  "use server";
  const account=await getAccount();
  if(!account?.roles.includes("admin")) redirect("/account?message=portal-denied");
  const db=await sessionClient(true);
  const target="/admin/people?tab=student&view=guardians&access=";
  const permissions=form.getAll("permissions");
  if(!permissions.length && form.get("suspend")!=="yes") redirect(target+"empty#guardian-access");
  const result=await db?.rpc("review_guardian_access",{
    p_guardian:form.get("guardian"),p_student:form.get("student"),p_revision:form.get("revision"),
    p_reason:form.get("reason"),p_permissions:permissions,
  });
  if(result?.error || result?.data!==true)redirect(target+"failed#guardian-access");
  revalidatePath("/", "layout");
  redirect(target+"saved#guardian-access");
}

export async function GuardianAccess({message}:{message?:string}){
  const result=await (await sessionClient())?.rpc("family_access_directory");
  if(result?.error||!Array.isArray(result?.data)) return <p role="alert">تعذّر تحميل أذونات الأسرة.</p>;
  return <section id="guardian-access" className="soft-card scroll-mt-20 space-y-3 p-4">
    <h2 className="font-bold">صلاحيات أولياء الأمور لكل طالب</h2>
    {message==="saved" && <p role="status">تم حفظ صلاحيات العلاقة.</p>}
    {message==="failed" && <p role="alert">تعذّر الحفظ. راجع أحدث حالة للعلاقة وحاول مجددًا.</p>}
    {message==="empty" && <p role="alert">اختر صلاحية أو أكّد تعليق الوصول.</p>}
    {!result.data.length && <p>لا توجد روابط حالية.</p>}
    {result.data.map((row:Entry)=><details key={row.guardian+row.student} className="border-t py-2">
      <summary className="cursor-pointer py-2">ولي الأمر {row.guardian_name} · الطالب {row.student_name} · {row.permissions===null?"النطاق السابق":row.permissions.length?row.permissions.length+" صلاحيات":"وصول معلّق"}</summary>
      <form action={changeAccess} className="grid gap-3">
        <input type="hidden" name="guardian" value={row.guardian}/>
        <input type="hidden" name="student" value={row.student}/>
        <input type="hidden" name="revision" value={row.revision}/>
        <p className="break-all text-sm">ولي الأمر <bdi>{row.guardian}</bdi> · الطالب <bdi>{row.student}</bdi></p>
        <fieldset className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <legend className="mb-2">العمليات المسموحة لهذا الابن فقط</legend>
          {Object.entries(labels).map(([key,label])=><label key={key} className="flex min-h-11 items-center gap-2">
            <input name="permissions" type="checkbox" value={key} defaultChecked={row.permissions===null||row.permissions.includes(key)}/>{label}
          </label>)}
        </fieldset>
        <label><input name="suspend" type="checkbox" value="yes"/> أؤكد تعليق الوصول عند إلغاء كل الصلاحيات</label>
        <label>سبب التغيير<input className="field" name="reason" minLength={3} maxLength={400} required/></label>
        <button className="min-h-11 rounded-lg bg-primary px-4 font-bold text-white">حفظ صلاحيات العلاقة</button>
      </form>
    </details>)}
  </section>;
}

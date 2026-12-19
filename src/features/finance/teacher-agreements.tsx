import { getAccount, sessionClient } from "@/lib/supabase/server";
import { money,timestamp } from "@/features/teachers/workspace";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function accept(form:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("teacher")) redirect("/account");
  const db=await sessionClient(true);
  const result=form.get("agree")==="yes"&&await db?.rpc("teacher_accept_agreement",{p_id:form.get("id")});
  revalidatePath("/teacher/finance");
  redirect("/teacher/finance?result="+(result&&result.data===true?"accepted":"failed"));
}

export async function TeacherAgreements({result}:{result?:string}) {
  const rows=await (await sessionClient())?.rpc("teacher_fixed_agreements");
  if(!Array.isArray(rows?.data)) return <p role="status">تعذر تحميل اتفاقيات الحصص.</p>;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">اتفاقيات أجر الحصة</h2>
    {result==="accepted"&&<p role="status">تم تسجيل موافقتك.</p>}
    {result==="failed"&&<p role="alert">تعذر قبول الاتفاقية. تحقق من صلاحيتها.</p>}
    {!rows.data.length&&<p>لا توجد اتفاقيات جديدة.</p>}
    {rows.data.map((r:{id:string;title:string;service:string|null;fee:string;start:string;end:string|null;accepted:string|null})=>
      <article key={r.id} className="space-y-2 border-t py-3">
        <h3>{r.title} · {r.service??"المقرر"} · {money(BigInt(r.fee))} لكل حصة مؤهلة</h3>
        <p>من {timestamp(r.start)} {r.end&&"إلى "+timestamp(r.end)}</p>
        {r.accepted?<p>وافق المدرس في {timestamp(r.accepted)}</p>:r.end&&new Date(r.end)<=new Date()?<p>انتهت المدة</p>:
          <form action={accept} className="grid gap-2"><input type="hidden" name="id" value={r.id}/>
            <label><input type="checkbox" required name="agree" value="yes"/> قرأت شروط الأجر والمدة وأوافق عليها</label>
            <button className="min-h-11 rounded-lg bg-primary text-white">تأكيد الموافقة</button>
          </form>}
      </article>)}
  </section>;
}

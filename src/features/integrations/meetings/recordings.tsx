import {sessionClient} from "@/lib/supabase/server";
import {timestamp} from "@/features/teachers/workspace";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";

async function approve(form:FormData){
  "use server";
  const result=await (await sessionClient(true))?.rpc("approve_recording",{p_id:form.get("id"),p_allow:form.get("allow")==="yes"});
  revalidatePath("/admin/approvals");
  revalidatePath("/student/schedule");
  redirect("/admin/approvals?message="+(result?.data===true?"recording-saved":"recording-error"));
}
export async function Recordings({admin=false,message}:{admin?:boolean;message?:string}){
  const response=await (await sessionClient())?.rpc("session_recordings",{p_admin:admin});
  if(!Array.isArray(response?.data)) return <p role="status">تعذر تحميل التسجيلات.</p>;
  if(!response.data.length) return null;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">تسجيلات الحصص</h2>
    {message==="recording-saved"&&<p role="status">تم تحديث الإتاحة.</p>}
    {message==="recording-error"&&<p role="alert">تعذر تحديث الإتاحة.</p>}
    {response.data.map((r:{id:string;title:string;start:string;approved:boolean})=><article key={r.id}>
      <h3>{r.title} · {timestamp(r.start)}</h3>
      {admin?<form action={approve}>
        <input name="id" type="hidden" value={r.id}/>
        <button name="allow" value={r.approved?"no":"yes"} className="min-h-11 underline">{r.approved?"وقف الإتاحة":"أؤكد ترخيص التسجيل وأتيحه للمشتركين المؤهلين"}</button>
      </form>:<a className="inline-flex min-h-11 items-center underline" href={"/api/session-recording?id="+r.id}>مشاهدة التسجيل</a>}
    </article>)}
  </section>;
}

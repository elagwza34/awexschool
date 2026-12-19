import { getAccount,sessionClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { timestamp } from "@/features/teachers/workspace";

const kinds={change:"تعديل الموعد",cancel:"إلغاء",absence:"اعتذار",emergency:"اعتذار طارئ"};
const decisions={cancel:"ألغيت الحصة",reject:"مرفوض",refer:"أحيل للمتابعة دون تغيير الجدول",substitute:"تم إسناد الحصة لبديل",reschedule:"تم تعديل الموعد"};
type Row={id:string;title:string;name:string;start:string;new_start?:string;candidates?:{id:string;name:string}[];kind:keyof typeof kinds;reason:string;decision:keyof typeof decisions|null;reply:string|null};

async function finish(form:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("teacher")) redirect("/account");
  const id=String(form.get("session"));
  const saved=await (await sessionClient(true))?.rpc("finish_teaching_session",{p_session:id});
  revalidatePath("/teacher","layout");
  redirect(saved?.data===true?"/teacher/attendance?session="+encodeURIComponent(id):"/teacher/sessions?result=session-error");
}

export function FinishSession({id}:{id:string}){
  return <form action={finish}>
    <input type="hidden" name="session" value={id}/>
    <button className="min-h-11 underline">أنهيت الحصة · مراجعة كشف الحضور</button>
  </form>;
}

async function submit(data:FormData){
  "use server";
  const admin=data.has("request");
  if(!(await getAccount())?.roles.includes(admin?"admin":"teacher")) redirect("/account");
  const db=await sessionClient(true);
  const decision=data.get("decision");
  const saved=admin&&(decision==="substitute"||decision==="reschedule")
    ?await db?.rpc("resolve_session_change",{p_request:data.get("request"),p_reply:data.get("reply"),
      p_substitute:decision==="substitute"?data.get("replacement")||null:null,
      p_start:decision==="reschedule"?data.get("start")||null:null})
    :admin?await db?.rpc("review_session_request",{p_request:data.get("request"),p_action:decision,p_reply:data.get("reply")}):
    await db?.rpc("request_session_change",{p_session:data.get("session"),p_kind:data.get("kind"),p_reason:data.get("reason")});
  revalidatePath("/teacher/sessions");
  revalidatePath("/admin/approvals");
  redirect((admin?"/admin/approvals?message=":"/teacher/sessions?result=")+(saved?.data?"session-saved":"session-error"));
}

export function SessionChange({id}:{id:string}){
  return <details>
    <summary className="cursor-pointer py-3">طلب تعديل أو إلغاء أو اعتذار</summary>
    <form className="grid gap-2" action={submit}>
      <input type="hidden" name="session" value={id}/>
      <label>الطلب<select className="field" name="kind">{Object.entries(kinds).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
      <label>السبب والموعد المقترح إن وجد<textarea className="field" name="reason" maxLength={500} required/></label>
      <p>الاعتذار العادي قبل الحصة بـ٢٤ ساعة على الأقل. يبقى الموعد ساريًا حتى قرار الإدارة.</p>
      <button className="min-h-11 underline">إرسال للإدارة</button>
    </form>
  </details>;
}

export async function SessionRequests({admin=false,message}:{admin?:boolean;message?:string}){
  if(!(await getAccount())?.roles.includes(admin?"admin":"teacher")) return null;
  const result=await (await sessionClient())?.rpc("session_change_list",{p_admin:admin});
  if(!Array.isArray(result?.data)) return <p>تعذر تحميل طلبات الجدول.</p>;
  return <section className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">طلبات الجدول</h2>
    {message==="session-saved"&&<p role="status">تم تسجيل الإجراء.</p>}
    {message==="session-error"&&<p role="alert">تعذر التسجيل. راجع أهلية البديل وتعارض الموعد والطلبات المعلقة.</p>}
    {!result.data.length&&<p>لا توجد طلبات.</p>}
    {result.data.map((r:Row)=><article key={r.id} className="border-t py-2">
      <h3>{r.name} · {r.title} · {timestamp(r.start)}</h3>
      <p>{kinds[r.kind]} · {r.reason}</p>
      {admin?<form action={submit} className="grid gap-2">
        <input type="hidden" name="request" value={r.id}/>
        <label>الرد<textarea className="field" name="reply" required maxLength={500}/></label>
        <label>الإجراء<select className="field" name="decision" required defaultValue="">
          <option value="reschedule">إعادة الجدولة</option>
          {!!r.candidates?.length&&<option value="substitute">تعيين بديل لهذه الحصة فقط</option>}
          <option value="" disabled>اختر الإجراء</option><option value="refer">إحالة للمتابعة دون تغيير الجدول</option>
          <option value="reject">رفض الطلب</option><option value="cancel">إلغاء الحصة فعليًا</option>
        </select></label>
        <label>الموعد الجديد بتوقيت القاهرة عند إعادة الجدولة<input type="datetime-local" name="start" className="field"/></label>
        {r.candidates?.length?<label>المدرس عند اختيار بديل<select name="replacement" className="field">
          <option value="">اختر مدرسًا</option>{r.candidates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>:<p>لا يوجد بديل مطابق متاح لهذا الموعد.</p>}
        <button className="min-h-11 underline">تسجيل القرار وتنفيذه</button>
      </form>:<p>{r.decision?decisions[r.decision]:"قيد المراجعة"} {r.new_start&&timestamp(r.new_start)} {r.reply}</p>}
    </article>)}
  </section>;
}

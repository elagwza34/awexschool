import { Records } from "@/shared/components/ui/records";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { OperationHistory } from "@/features/teachers/operation-history";

async function mark(group:string|null, day:string|null, form:FormData) {
  "use server";
  if(!(await getAccount())?.roles.includes("teacher")) redirect("/account");
  const db=await sessionClient(true);
  const session=String(form.get("session")??"");
  const params=new URLSearchParams({session});
  if(group) params.set("group",group);
  if(day) params.set("day",day);
  const path="/teacher/attendance?"+params.toString()+"&result=";
  if(form.has("confirm")) {
    const saved=await db?.rpc("confirm_execution",{p_session:session});
    revalidatePath("/teacher","layout");
    redirect(path+encodeURIComponent(saved?.data??"failed"));
  }
  const result=await db?.rpc("teacher_review_mark",{p_session:session,p_student:form.get("student"),
    p_status:form.get("status"),p_previous:form.get("previous")||null,p_reason:form.get("reason")||null});
  revalidatePath("/teacher","layout");
  redirect(path+(result?.data===true?"marked":"failed"));
}

export async function TeacherReview({session,result,group,day}:{session:string;result?:string;group?:string;day?:string}) {
  const submit=mark.bind(null,group??null,day??null);
  const db=await sessionClient();
  const rows=await db?.rpc("teacher_session_marks",{p_session:session});
  if(!Array.isArray(rows?.data)) return <p>لا يتوفر كشف حضور معتمد لهذه الحصة.</p>;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">مراجعة الحضور</h2>
    <dl className="ts-summary">
      {Object.entries({present:"حاضر",late:"متأخر",absent:"غائب",excused:"بعذر",pending:"غير محسوم"}).map(([key,label])=>
        <div key={key}><dt>{label}</dt><dd>{rows.data.filter((r:{reviewed:string|null;status:string|null})=>
          (r.reviewed&&r.status?r.status:"pending")===key).length}</dd></div>)}
    </dl>
    <OperationHistory view="executor" resource={session} kind="excuse"/>
    {rows.data.some((r:{reviewed:string|null})=>!r.reviewed)&&<p role="status">الكشف غير مكتمل. نسبة الحضور مؤقتة حتى حسم السجلات المتبقية.</p>}
    {result==="marked"&&<p role="status">تم حفظ المراجعة.</p>}
    {result==="failed"&&<p role="alert">تعذر الحفظ. راجع مهلة المراجعة وآخر حالة وسبب التصحيح.</p>}
    {result==="incomplete"&&<p role="alert">اعتمد كشف الحضور بالكامل قبل تأكيد التنفيذ.</p>}
    {result==="approved"&&<p role="status">تم تأكيد التنفيذ واعتماد أجر الحصة.</p>}
    {result==="review"&&<p role="status">تم تأكيد التنفيذ والمستحق ينتظر مراجعة الإدارة.</p>}
    {result==="agreement"&&<p role="status">تم تسجيل التنفيذ. راجع الإدارة بشأن الاتفاقية السارية.</p>}
    <Records layout="list" label="بحث في كشف الحضور" labels={rows.data.map((r:{name:string})=>r.name)}
      categories={rows.data.map((r:{reviewed:string|null;open:boolean})=>r.reviewed?"معتمد":r.open?"بانتظار المراجعة":"انتهت المهلة")}>
    {rows.data.map((r:{student:string;connection?:{seconds:number|null;suggestion:string|null};name:string;status:string|null;open:boolean;reviewed:string|null})=>
      r.status==="excused"?<p key={r.student}>{r.name} · غياب بعذر معتمد</p>:
      <form key={r.student} className="grid items-end gap-3 border-t py-3 md:grid-cols-4" action={submit}>
        <input type="hidden" name="session" value={session}/>
        <input type="hidden" name="student" value={r.student}/>
        <input type="hidden" name="previous" value={r.status??""}/>
        <p>{r.name} · {r.reviewed?"معتمد":r.open?"بانتظار المراجعة":"انتهت المهلة"}{r.connection?.seconds!=null&&<small className="block">اتصال فعلي {Math.floor(r.connection.seconds/60)} دقيقة · {r.connection.suggestion==="present"?"مقترح حاضر":r.connection.suggestion==="late"?"مقترح متأخر":r.connection.suggestion==="absent"?"مدة حضور غير كافية · مقترح غائب":"يحتاج مراجعة"}</small>}</p>
        <label>الحالة<select disabled={!r.reviewed&&!r.open} className="field" name="status" required defaultValue={r.status??r.connection?.suggestion??""}>
          <option disabled value="">غير مسجل</option><option value="present">حاضر</option>
          <option value="late">متأخر</option><option value="absent">غائب</option></select></label>
        {(r.reviewed||r.open)&&<><label>سبب تغيير الحالة<textarea className="field" name="reason" maxLength={500}/></label>
        <button className="min-h-11 rounded-lg bg-primary text-white">{r.reviewed?"تصحيح":"اعتماد"}</button></>}
      </form>)}
    </Records>
    <form action={submit}>
      <input type="hidden" name="session" value={session}/>
      <button name="confirm" className="min-h-11 rounded-lg border px-4">أؤكد أنني نفذت الحصة بنفسي</button>
    </form>
  </section>;
}

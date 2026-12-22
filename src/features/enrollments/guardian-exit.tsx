import {GuardianHandoff} from "@/features/finance/guardian-handoff";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { setAccountStatus } from "@/features/auth/admin-user-actions";

type Exit = {
  id:string; guardian:string; display_name:string; reason:string|null;
  state:"requested"|"rejected"|"closing"|"closed"|"reopening"|"reopened";
  opened:string; links:number; pending_refunds:number; unresolved_claims:number; security_hold:boolean;
};
const labels = {
  requested:"طلب إغلاق قيد المراجعة",rejected:"رُفض طلب الإغلاق",closing:"إغلاق لم يكتمل التحقق منه",
  closed:"الحساب مغلق",reopening:"إعادة تفعيل قيد التحقق",reopened:"أعيد التفعيل دون استعادة الروابط",
};

async function requestClosure(form:FormData) {
  "use server";
  const account=await getAccount();
  if(!account?.roles.includes("parent") || account.roles.length!==1 || form.get("confirm")!=="yes")
    redirect("/account?message=portal-denied");
  const db=await sessionClient(true);
  const result=await db?.rpc("request_guardian_exit");
  redirect("/account?portal=parent&message="+(result?.data===true?"exit-requested":"exit-failed"));
}

export async function GuardianExit({admin=false}:{admin?:boolean}){
  const db=await sessionClient();
  const result=await db?.rpc("guardian_exit_queue");
  if(!Array.isArray(result?.data)||result.error)return <p role="alert">تعذر تحميل طلبات إغلاق حساب ولي الأمر.</p>;
  const rows:Exit[]=result.data;
  const first=rows[0];
  if(!admin)return <details id="guardian-exit" className="soft-card space-y-3 p-4">
    <summary className="cursor-pointer font-bold">طلب إغلاق حساب ولي الأمر</summary>
    <p>بعد تحقق الإدارة تُسحب صلاحيات المتابعة وتُوقف الجلسات. تظل حسابات الأبناء واشتراكاتهم وصلاحيات الأولياء الآخرين مستقلة.</p>
    <p>تُحفظ المستندات والتسويات المالية. تواصل مع الإدارة للتحقق من هويتك عند طلب مستند أو إعادة التفعيل. يتطلب الربط طلبًا جديدًا.</p>
    {first&&<p role="status">{labels[first.state]} {first.state==="rejected"&&first.reason}</p>}
    {(!first||["rejected","reopened"].includes(first.state))&&<form action={requestClosure} className="grid gap-3">
      <label><input type="checkbox" name="confirm" value="yes" required/> أطلب مراجعة إغلاق حسابي وسحب روابط المتابعة عند الاعتماد</label>
      <button className="min-h-11 rounded-lg border border-border">إرسال طلب الإغلاق</button>
    </form>}
  </details>;
  if(!rows.length)return null;
  return <section className="soft-card space-y-4 p-4">
    <h2 className="font-bold">طلبات إغلاق حسابات أولياء الأمور وإعادة التفعيل</h2>
    {rows.map(row=>{
      const activate=row.state==="closed"||row.state==="reopening";
      return <details key={row.id} className="space-y-3">
        <summary className="cursor-pointer">{row.display_name} · {labels[row.state]} · {new Date(row.opened).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</summary>
        <p>روابط حالية {row.links} · مطالبات قيد المراجعة {row.unresolved_claims} · استردادات معلقة {row.pending_refunds}</p>
        {row.state==="closed"&&!row.security_hold&&<GuardianHandoff closure={row.id}/>}
        {row.security_hold?<p>يلزم حسم الإيقاف الأمني قبل استكمال الطلب.</p>:<form action={setAccountStatus} className="grid gap-2">
          <input type="hidden" name="exitId" value={row.id}/>
          <input type="hidden" name="userId" value={row.guardian}/>
          <input type="hidden" name="tab" value="parent"/>
          <label>سبب القرار دون بيانات خاصة<input className="field" required name="reason" minLength={3} maxLength={500}/></label>
          <label>{activate?"مرجع تحقق جديد من الهوية وطلب العودة":"مرجع التحقق من الهوية للاعتماد"}<input className="field" name="identity" required={activate||row.state==="closing"} minLength={6} maxLength={120}/></label>
          {!activate&&<label>مرجع مراجعة الالتزامات وحفظ المستندات وقناة التسوية للاعتماد<input className="field" name="settlement" minLength={6} maxLength={120}/></label>}
          <button className="min-h-11 rounded-lg border border-border" name="action" value={activate?"reactivate":"deactivate"}>
            {activate?"اعتماد العودة دون استعادة الروابط":"اعتماد الإغلاق وإبطال الجلسات"}</button>
          {row.state==="requested"&&<button className="min-h-11 underline" name="action" value="reject">رفض طلب الإغلاق</button>}
        </form>}
      </details>;
    })}
  </section>;
}

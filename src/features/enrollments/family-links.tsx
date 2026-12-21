"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

type Request = {
  id: string;
  paired: string | null;
  closed: string | null;
  removing: boolean;
  decision: boolean | null;
  student?: string;
  guardian?: string;
  student_name?: string;
  guardian_name?: string;
  opened: string;
};
type Link = { id: string; name: string; as_student: boolean };
export type FamilyState = { requests: Request[]; links: Link[] };
type Role = "admin" | "student" | "parent";
const button = "min-h-11 rounded-lg border border-border px-3 font-semibold disabled:opacity-50";

export function FamilyLinks({ role, data }: { role: Role; data: FamilyState }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const admin = role === "admin";
  const pending = data.requests.some(r => !r.paired && !r.closed);
  async function send(action: string, id: string | null, evidence?: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const db = createClient();
      const result = admin
        ? await db.rpc("review_family_link", { p_id: id, p_approve: action === "approve", p_evidence: evidence, p_verified: action === "approve" })
        : await db.rpc("request_family_link", { p_action: action, p_id: id });
      if (result.error || !result.data) {
        setMessage("تعذر تنفيذ الطلب. تحقق من الرمز وحالة الطلب ثم أعد المحاولة.");
        return;
      }
      setMessage("تم حفظ الإجراء.");
      router.refresh();
    } catch {
      setMessage("تعذر الاتصال. حدّث الصفحة للتحقق من حالة الطلب.");
    } finally {
      setBusy(false);
    }
  }
  return <details open={role==="parent"&&!data.links.length} className="soft-card space-y-3 p-4">
    <summary className="cursor-pointer py-2 font-bold">{admin ? "مراجعة روابط أولياء الأمور" : "روابط الأسرة"}</summary>
    {message && <p role="status">{message}</p>}
    {!admin && <>
      {role==="parent"&&<p>لكل ابن حساب طالب مستقل. أنشئ رمزًا وأدخله من «حسابي» في حساب الطالب، أو أدخل هنا الرمز الذي أنشأه ابنك.</p>}
      <p>شارك رمز الربط مع الطرف الآخر فقط. لن تتاح بيانات الطالب قبل تحقق الإدارة من الهوية وصلة القرابة واعتماد الرابط.</p>
      {!pending && <button type="button" disabled={busy} className={button} onClick={() => send(role, null)}>إنشاء رمز ربط</button>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        void send("join", String(new FormData(form).get("code")).trim());
        form.reset();
      }}>
        <label className="grid min-w-0 flex-1 gap-1">رمز الربط المستلم
          <input name="code" dir="ltr" autoComplete="off" className="field min-w-0" required maxLength={36} minLength={36}/>
        </label>
        <button disabled={busy} className={button}>إرسال للمراجعة</button>
      </form>
      <h3 className="font-bold">الروابط الحالية</h3>
      {!data.links.length && <p>لا توجد روابط نشطة.</p>}
      {data.links.map(link => <div key={link.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>{link.name} · {link.id.slice(0,8)}</span>
        <button type="button" disabled={busy} className={button} onClick={() => send(link.as_student ? "remove_parent" : "remove_student",link.id)}>طلب فك الربط</button>
      </div>)}
    </>}
    <h3 className="font-bold">طلبات الربط وفك الربط</h3>
    {!data.requests.length && <p>لا توجد طلبات.</p>}
    {data.requests.map(r => <article key={r.id} className="grid min-w-0 gap-2 border-t border-border pt-3">
      <p>{r.removing ? "فك ربط" : "ربط"} · {new Date(r.opened).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} · {
        r.closed ? r.decision === null ? "مسحوب" : r.decision ? "مقبول" : "مرفوض" : r.paired ? "بانتظار الإدارة" : "بانتظار الطرف الآخر"}</p>
      {!admin && !r.closed && <>
        {!r.paired && <code dir="ltr" className="select-all break-all">{r.id}</code>}
        <button type="button" disabled={busy} className={button} onClick={() => send("cancel",r.id)}>سحب الطلب</button>
      </>}
      {admin && <form className="grid min-w-0 gap-2" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const approve = form.get("decision") === "approve";
        if (approve && form.get("verified") !== "on") {
          setMessage("يجب التحقق من الهوية والعلاقة قبل الاعتماد.");
          return;
        }
        void send(approve ? "approve" : "reject",r.id,String(form.get("evidence")).trim());
      }}>
        <p className="break-all">الطالب {r.student_name} <bdi>{r.student}</bdi></p>
        <p className="break-all">ولي الأمر {r.guardian_name} <bdi>{r.guardian}</bdi></p>
        <label>القرار<select name="decision" className="field" required defaultValue="">
          <option value="" disabled>اختر القرار</option><option value="approve">اعتماد</option><option value="reject">رفض</option>
        </select></label>
        <label><input type="checkbox" name="verified"/> تحققت من الهوية وصلة القرابة وصحة الإجراء</label>
        <label>مرجع التحقق أو سبب الرفض دون بيانات حساسة<input name="evidence" required minLength={3} maxLength={500} className="field"/></label>
        <button className={button} disabled={busy}>تسجيل القرار</button>
      </form>}
    </article>)}
  </details>;
}

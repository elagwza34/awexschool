"use client";
import { FamilyDocuments, type Evidence } from "./family-documents";
import { labels } from "./guardian-labels";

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

type Intake = {request:string; contact:string; relation:string; new_student:boolean;cleared?:boolean};
export function FamilyLinks({ role, data, evidence=[], intake=[] }: { role: Role; data: FamilyState; evidence?:Evidence[]; intake?:Intake[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const admin = role === "admin";
  const pending = data.requests.some(r => !r.paired && !r.closed);
  const needsClearance=(id:string)=>intake.some(item=>item.request===id && item.new_student && !item.cleared);
  async function send(action: string, id: string | null, evidence?: string, fields?:FormData) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const db = createClient();
      const result = action==="direct" && fields
        ? await db.rpc("submit_family_intake",{p_email:fields.get("email"),p_relation:fields.get("relation"),p_new:fields.get("kind")==="new"})
        : admin && action==="clear"
        ? await db.rpc("clear_student_registration",{p_id:id,p_evidence:evidence,p_verified:fields?.get("verified")==="on"})
        : admin && intake.some(row=>row.request===id)
        ? action==="approve" ? await db.rpc("review_verified_intake",{p_id:id,p_permissions:fields?.getAll("permissions"),p_evidence:evidence})
          : await db.rpc("reject_family_intake",{p_request:id,p_reason:evidence})
        : admin && action==="approve" && data.requests.some(row=>row.id===id&&!row.removing)
        ? await db.rpc("review_scoped_family_link",{p_id:id,p_student:null,p_permissions:fields?.getAll("permissions"),p_evidence:evidence})
        : admin
        ? await db.rpc("review_family_link", { p_id: id, p_approve: action === "approve", p_evidence: evidence, p_verified: action === "approve" })
        : await db.rpc("request_family_link", { p_action: action, p_id: id });
      if (result.error || !result.data) {
        setMessage("تعذر تنفيذ الطلب. تحقق من البيانات وحالة الطلب ثم أعد المحاولة.");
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
  const content = <div className="space-y-3">
    {message && <p role="status">{message}</p>}
    {!admin && <>
      {role==="parent"&&<>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={e=>{e.preventDefault();void send("direct",null,undefined,new FormData(e.currentTarget));}}>
          <h3 className="font-bold md:col-span-2">طلب إضافة ابن</h3>
          <label>نوع الطلب<select className="field" name="kind"><option value="existing">ربط طالب موجود</option><option value="new">تسجيل ابن جديد</option></select></label>
          <label>صلة القرابة<input className="field" name="relation" minLength={2} maxLength={60} required/></label>
          <label>البريد الإلكتروني للطالب<input className="field" type="email" name="email" dir="ltr" maxLength={254} required/></label>
          <button disabled={busy} className={button}>إرسال الطلب للإدارة</button>
          <p className="md:col-span-2">لكل ابن حساب مستقل. تراجع الإدارة الهوية وصلة القرابة قبل الربط. لا يلزم رمز من الطالب.</p>
        </form>
        <h3 className="font-bold">الربط برمز اختياري</h3>
      </>}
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
    {!admin && <h3 className="font-bold">طلبات الربط وفك الربط</h3>}
    {!data.requests.length && <p>لا توجد طلبات.</p>}
    {data.requests.map(r => <article key={r.id} className="grid min-w-0 gap-2 border-t border-border pt-3">
      {!admin && <p>{r.removing ? "فك ربط" : "ربط"} · {new Date(r.opened).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} · {
        r.closed ? r.decision === null ? "مسحوب" : r.decision ? "مقبول" : "مرفوض" : r.paired ? "بانتظار الإدارة" : "بانتظار الطرف الآخر"}</p>}
      {intake.filter(item=>item.request===r.id).map(item=><p key={item.request} className="break-all">{item.new_student?"تسجيل ابن جديد":"ربط طالب موجود"} · {item.relation} · <bdi>{item.contact}</bdi></p>)}
      {role!=="student" && r.paired && !r.removing && <FamilyDocuments admin={admin} id={r.id} closed={!!r.closed} steps={evidence.filter(row=>row.request===r.id)}/>}
      {!r.closed && intake.some(item=>item.request===r.id && item.new_student) && <p>
        {needsClearance(r.id) ? "بانتظار التحقق من الهوية وصلة القرابة قبل إنشاء الحساب."
          : admin ? "تم السماح بالتسجيل. اعتمد الربط بعد تفعيل حساب الطالب بنفس البريد ومراجعة صلاحيات ولي الأمر."
          : "وافقت الإدارة على التسجيل. يفتح الطالب صفحة التسجيل في متصفح مستقل ويختار طالب بنفس البريد ويفعّله بنفسه. تراجع الإدارة الربط بعد التفعيل."}
      </p>}
      {!admin && !r.closed && <>
        {!r.paired && <code dir="ltr" className="select-all break-all">{r.id}</code>}
        <button type="button" disabled={busy} className={button} onClick={() => send("cancel",r.id)}>سحب الطلب</button>
      </>}
      {admin && <form className="grid min-w-0 gap-2" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const approve = form.get("decision") === "approve";
        if (approve && !r.removing && !needsClearance(r.id) && !form.has("permissions")) {
          setMessage("اختر صلاحية واحدة على الأقل بعد التحقق من التفويض.");
          return;
        }
        if (approve && form.get("verified") !== "on") {
          setMessage("يجب التحقق من الهوية والعلاقة قبل الاعتماد.");
          return;
        }
        void send(approve ? needsClearance(r.id) ? "clear" : "approve" : "reject",r.id,String(form.get("evidence")).trim(),form);
      }}>
        {r.student ? <p className="break-all">الطالب {r.student_name} <bdi>{r.student}</bdi></p> : null}
        <p className="break-all">ولي الأمر {r.guardian_name} <bdi>{r.guardian}</bdi></p>
        <label>القرار<select name="decision" className="field" required defaultValue="">
          <option value="" disabled>اختر القرار</option><option value="approve" disabled={evidence.some(e=>e.request===r.id&&e.current_step&&e.stage!=="accepted")}>{needsClearance(r.id)?"السماح بتسجيل الطالب دون ربط":"اعتماد"}</option><option value="reject">رفض</option>
        </select></label>
        <label><input type="checkbox" name="verified"/> تحققت من الهوية وصلة القرابة وصحة الإجراء</label>
        {!r.removing&&!needsClearance(r.id)&&<fieldset className="grid gap-2 sm:grid-cols-2"><legend>صلاحيات ولي الأمر عند الاعتماد</legend>
          {Object.entries(labels).map(([id,label])=><label className="flex items-center gap-2 min-h-11" key={id}><input type="checkbox" name="permissions" value={id} />{label}</label>)}
        </fieldset>}
        <label>مرجع التحقق أو سبب الرفض دون بيانات حساسة<input name="evidence" required minLength={3} maxLength={500} className="field"/></label>
        <button className={button} disabled={busy}>تسجيل القرار</button>
      </form>}
    </article>)}
  </div>;
  return admin ? content : <details open={role==="parent"} className="soft-card space-y-3 p-4"><summary className="cursor-pointer py-2 font-bold">روابط الأسرة</summary>{content}</details>;
}
